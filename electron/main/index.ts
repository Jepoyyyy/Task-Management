import { app, BrowserWindow } from 'electron';
import { join } from 'path';
import { startLocalApiServerWithFallback, type AppServices, type RunningApiServer } from './api/server';
import { openDatabase, type DatabaseContext } from './db/connection';
import { AppEventBus } from './events/event-bus';
import { registerIpcHandlers } from './ipc/register-ipc';
import { GitService } from './services/git-service';
import { MilestoneService } from './services/milestone-service';
import { PtyService } from './services/pty-service';
import { RepoService } from './services/repo-service';
import { ScannerService } from './services/scanner-service';
import { SettingsService } from './services/settings-service';
import { TaskService } from './services/task-service';
import { WorkflowStageService } from './services/workflow-stage-service';
import { pathToFileURL } from 'url';
import { StructuredLogger } from './utils/logger';

// Keep userData directory stable at ~/.config/repo-task-manager/ (D-030, BR-16)
app.setName('repo-task-manager');

let mainWindow: BrowserWindow | null = null;
let dbCtx: DatabaseContext | null = null;
let apiServer: RunningApiServer | null = null;
let services: AppServices | null = null;
let unregisterIpc: (() => void) | null = null;

let isQuitting = false;

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'TaskSelf',
    backgroundColor: '#FAF9F7',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const devRendererUrl = process.env.ELECTRON_RENDERER_URL;
  const prodRendererPath = join(__dirname, '../renderer/index.html');
  const prodRendererUrl = pathToFileURL(prodRendererPath).href;

  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    try {
      if (devRendererUrl) {
        if (new URL(targetUrl).origin !== new URL(devRendererUrl).origin) {
          event.preventDefault();
        }
      } else {
        const allowedBase = prodRendererUrl.split('#')[0];
        if (!targetUrl.startsWith(allowedBase)) {
          event.preventDefault();
        }
      }
    } catch {
      event.preventDefault();
    }
  });

  if (devRendererUrl) {
    void mainWindow.loadURL(devRendererUrl);
  } else {
    void mainWindow.loadFile(prodRendererPath);
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

async function bootstrap(): Promise<void> {
  const userDataDir = app.getPath('userData');
  const dbPath = join(userDataDir, 'data.db');
  const logPath = join(userDataDir, 'logs', 'app.log');

  dbCtx = openDatabase(dbPath);
  const logger = new StructuredLogger(logPath);
  const eventBus = new AppEventBus();

  const repoService = new RepoService(dbCtx.db);
  const workflowStageService = new WorkflowStageService(dbCtx.db);
  const milestoneService = new MilestoneService(dbCtx.db, repoService, workflowStageService);
  const taskService = new TaskService(dbCtx.db, repoService, milestoneService);
  const scannerService = new ScannerService(dbCtx.db, repoService, milestoneService);
  const settingsService = new SettingsService(dbCtx.db, dbPath);
  const ptyService = new PtyService(
    dbCtx.db,
    repoService,
    milestoneService,
    workflowStageService,
    settingsService,
    scannerService
  );
  const gitService = new GitService(repoService, milestoneService, taskService);

  services = {
    repoService,
    milestoneService,
    taskService,
    scannerService,
    workflowStageService,
    ptyService,
    gitService,
    settingsService,
    eventBus,
    logger,
  };

  const configuredPort = settingsService.getApiPort();
  try {
    apiServer = await startLocalApiServerWithFallback(services, configuredPort);
  } catch (err) {
    logger.error('startup.api_failed', {
      port: configuredPort,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  unregisterIpc = registerIpcHandlers(services, () => mainWindow);
  createWindow();
}

app.whenReady().then(() => {
  void bootstrap().catch((err) => {
    console.error('TaskSelf bootstrap failed:', err);
    app.quit();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('before-quit', (event) => {
  if (isQuitting) return;
  event.preventDefault();
  isQuitting = true;
  void (async () => {
    try {
      services?.ptyService.killAll();
      unregisterIpc?.();
      await apiServer?.close().catch(() => undefined);
      dbCtx?.close();
    } finally {
      app.quit();
    }
  })();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

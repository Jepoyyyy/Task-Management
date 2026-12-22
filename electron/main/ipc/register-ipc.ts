import { BrowserWindow, dialog, ipcMain } from 'electron';
import { existsSync } from 'fs';
import { dirname } from 'path';
import {
  DomainError,
  ERROR_CODES,
  type IpcResult,
  type StartWorkflowSessionInput,
} from '@shared/contracts';
import type { AppServices } from '../api/server';

function toIpcError(err: unknown): { code: typeof ERROR_CODES[keyof typeof ERROR_CODES]; message: string } {
  if (err instanceof DomainError) {
    return { code: err.code, message: err.message };
  }
  return {
    code: ERROR_CODES.INTERNAL_ERROR,
    message: err instanceof Error ? err.message : String(err),
  };
}

function resolveDialogDefaultPath(defaultPath?: string): string | undefined {
  if (!defaultPath) return undefined;
  if (existsSync(defaultPath)) return defaultPath;
  const parent = dirname(defaultPath);
  if (parent && parent !== defaultPath && existsSync(parent)) return parent;
  return undefined;
}

export function registerIpcHandlers(
  services: AppServices,
  getMainWindow: () => BrowserWindow | null
): () => void {
  ipcMain.handle('rtm:get-api-base-url', () => {
    const s = services.settingsService.get();
    return `http://127.0.0.1:${s.active_api_port}`;
  });

  ipcMain.handle('rtm:dialog:pick-folder', async (_ev, defaultPath?: string) => {
    const parent = getMainWindow() ?? BrowserWindow.getFocusedWindow();
    const options: Electron.OpenDialogOptions = {
      defaultPath: resolveDialogDefaultPath(defaultPath),
      properties: ['openDirectory'],
    };
    const res = parent
      ? await dialog.showOpenDialog(parent, options)
      : await dialog.showOpenDialog(options);
    if (res.canceled || res.filePaths.length === 0) return null;
    return res.filePaths[0];
  });

  ipcMain.handle(
    'rtm:dialog:pick-path',
    async (_ev, mode: 'file' | 'folder', defaultPath?: string) => {
      const parent = getMainWindow() ?? BrowserWindow.getFocusedWindow();
      const options: Electron.OpenDialogOptions = {
        defaultPath: resolveDialogDefaultPath(defaultPath),
        properties: mode === 'folder' ? ['openDirectory'] : ['openFile'],
      };
      const res = parent
        ? await dialog.showOpenDialog(parent, options)
        : await dialog.showOpenDialog(options);
      if (res.canceled || res.filePaths.length === 0) return null;
      return res.filePaths[0];
    }
  );

  ipcMain.handle(
    'rtm:pty:start',
    async (_ev, req: StartWorkflowSessionInput): Promise<IpcResult<unknown>> => {
      try {
        const session = await services.ptyService.startWorkflowSession(req);
        services.eventBus.emitDataChanged({
          entity: 'repository',
          action: 'updated',
          repository_id: req.repositoryId,
        });
        return { ok: true, data: session };
      } catch (err) {
        return { ok: false, error: toIpcError(err) };
      }
    }
  );

  ipcMain.on('rtm:pty:write', (_ev, sessionId: string, data: string) => {
    services.ptyService.write(sessionId, data);
  });

  ipcMain.on('rtm:pty:resize', (_ev, sessionId: string, cols: number, rows: number) => {
    services.ptyService.resize(sessionId, cols, rows);
  });

  ipcMain.handle('rtm:pty:close-and-rescan', async (_ev, sessionId: string): Promise<IpcResult<unknown>> => {
    try {
      const scanResult = await services.ptyService.closeAndRescan(sessionId);
      services.eventBus.emitDataChanged({ entity: 'scan', action: 'scanned' });
      return { ok: true, data: scanResult };
    } catch (err) {
      return { ok: false, error: toIpcError(err) };
    }
  });

  ipcMain.handle('rtm:pty:active-sessions', () => {
    return services.ptyService.getActiveSessions();
  });

  // Push real-time main-process events -> Renderer (BF-05, TS-05)
  const unsubData = services.eventBus.onDataChanged((ev) => {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send('rtm:data-changed', ev);
    }
  });

  const unsubWorkflow = services.eventBus.onWorkflowCompleted((ev) => {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send('rtm:workflow-completed', ev);
    }
  });

  const unsubPtyData = services.ptyService.onData((ev) => {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send('rtm:pty:data', ev);
    }
  });

  const unsubPtyExit = services.ptyService.onExit((ev) => {
    const win = getMainWindow();
    if (win && !win.isDestroyed()) {
      win.webContents.send('rtm:pty:exit', ev);
    }
    services.eventBus.emitDataChanged({
      entity: 'repository',
      action: 'updated',
      repository_id: ev.repository_id,
    });
  });

  return () => {
    unsubData();
    unsubWorkflow();
    unsubPtyData();
    unsubPtyExit();
    ipcMain.removeHandler('rtm:get-api-base-url');
    ipcMain.removeHandler('rtm:dialog:pick-folder');
    ipcMain.removeHandler('rtm:dialog:pick-path');
    ipcMain.removeHandler('rtm:pty:start');
    ipcMain.removeHandler('rtm:pty:close-and-rescan');
    ipcMain.removeHandler('rtm:pty:active-sessions');
    ipcMain.removeAllListeners('rtm:pty:write');
    ipcMain.removeAllListeners('rtm:pty:resize');
  };
}

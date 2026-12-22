import { createServer } from 'http';
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createApiApp,
  startLocalApiServerWithFallback,
  type AppServices,
} from '../../electron/main/api/server';
import { openDatabase, type DatabaseContext } from '../../electron/main/db/connection';
import { AppEventBus } from '../../electron/main/events/event-bus';
import { GitService } from '../../electron/main/services/git-service';
import { MilestoneService } from '../../electron/main/services/milestone-service';
import { PtyService } from '../../electron/main/services/pty-service';
import { RepoService } from '../../electron/main/services/repo-service';
import { ScannerService } from '../../electron/main/services/scanner-service';
import { SettingsService } from '../../electron/main/services/settings-service';
import { TaskService } from '../../electron/main/services/task-service';
import { WorkflowStageService } from '../../electron/main/services/workflow-stage-service';
import { StructuredLogger } from '../../electron/main/utils/logger';

describe('Embedded Hono Local REST API (T-10, AC-14)', () => {
  let ctx: DatabaseContext;
  let tempDir: string;
  let services: AppServices;

  beforeEach(() => {
    ctx = openDatabase(':memory:');
    tempDir = mkdtempSync(join(tmpdir(), 'rtm-api-'));
    writeFileSync(join(tempDir, 'main.ts'), 'export const v = 1;\n');

    const repoService = new RepoService(ctx.db);
    const workflowStageService = new WorkflowStageService(ctx.db);
    const milestoneService = new MilestoneService(ctx.db, repoService, workflowStageService);
    const taskService = new TaskService(ctx.db, repoService, milestoneService);
    const scannerService = new ScannerService(ctx.db, repoService, milestoneService);
    const settingsService = new SettingsService(ctx.db, ':memory:');
    const ptyService = new PtyService(
      ctx.db,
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
      eventBus: new AppEventBus(),
      logger: new StructuredLogger(null),
    };
  });

  afterEach(() => {
    ctx.close();
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('serves repository, task CRUD, PATCH done, and broadcasts real-time EventBus events', async () => {
    const app = createApiApp(services);
    const events: Array<{ entity: string; action: string }> = [];
    services.eventBus.onDataChanged((ev) => events.push({ entity: ev.entity, action: ev.action }));

    const health = await app.request('/api/health');
    expect(health.status).toBe(200);

    const createRepoRes = await app.request('/api/repositories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ root_path: tempDir, name: 'ApiRepo' }),
    });
    expect(createRepoRes.status).toBe(201);
    const { data: repo } = (await createRepoRes.json()) as { data: { id: string } };

    const createTaskRes = await app.request('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        repository_id: repo.id,
        title: 'API coding task',
        task_type: 'coding',
        target_path: 'main.ts',
      }),
    });
    expect(createTaskRes.status).toBe(201);
    const { data: task } = (await createTaskRes.json()) as { data: { id: string; status: string } };
    expect(task.status).toBe('todo');

    // AI Agent updates task to Done -> persists and emits live data-changed event
    const patchRes = await app.request(`/api/tasks/${task.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'done' }),
    });
    expect(patchRes.status).toBe(200);
    const { data: updated } = (await patchRes.json()) as { data: { status: string } };
    expect(updated.status).toBe('done');

    expect(events).toContainEqual({ entity: 'task', action: 'updated' });
  });

  it('falls back to an ephemeral 127.0.0.1 port when preferred port is already in use', async () => {
    const blocker = createServer((_req, res) => {
      res.writeHead(200);
      res.end('occupied');
    });

    await new Promise<void>((resolve) => {
      blocker.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = blocker.address();
    const occupiedPort = typeof addr === 'object' && addr ? addr.port : 0;
    expect(occupiedPort).toBeGreaterThan(0);

    let fallback: Awaited<ReturnType<typeof startLocalApiServerWithFallback>> | null = null;
    try {
      fallback = await startLocalApiServerWithFallback(services, occupiedPort);
      expect(fallback.port).not.toBe(occupiedPort);
      expect(fallback.port).toBeGreaterThan(0);

      const settings = services.settingsService.get();
      expect(settings.active_api_port).toBe(fallback.port);
      expect(settings.api_port_error).toContain(String(occupiedPort));
      expect(settings.api_port_error).toContain(String(fallback.port));

      const res = await fetch(`http://127.0.0.1:${fallback.port}/api/settings`);
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        data: { active_api_port: number; api_port_error: string | null };
      };
      expect(body.data.active_api_port).toBe(fallback.port);
      expect(body.data.api_port_error).toBeTruthy();
    } finally {
      if (fallback) {
        await fallback.close();
      }
      await new Promise<void>((resolve) => blocker.close(() => resolve()));
    }
  });
});

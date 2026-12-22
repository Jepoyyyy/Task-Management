import { serve } from '@hono/node-server';
import { Hono, type Context } from 'hono';
import { cors } from 'hono/cors';
import type { Server } from 'http';
import {
  CompleteWorkflowSessionSchema,
  DomainError,
  ERROR_CODES,
  type TaskPriority,
  type TaskStatus,
  type TaskType,
} from '@shared/contracts';
import type { AppEventBus } from '../events/event-bus';
import type { GitService } from '../services/git-service';
import type { MilestoneService } from '../services/milestone-service';
import type { PtyService } from '../services/pty-service';
import type { RepoService } from '../services/repo-service';
import type { ScannerService } from '../services/scanner-service';
import type { SettingsService } from '../services/settings-service';
import type { TaskService } from '../services/task-service';
import type { WorkflowStageService } from '../services/workflow-stage-service';
import type { StructuredLogger } from '../utils/logger';

export interface AppServices {
  repoService: RepoService;
  milestoneService: MilestoneService;
  taskService: TaskService;
  scannerService: ScannerService;
  workflowStageService: WorkflowStageService;
  ptyService: PtyService;
  gitService: GitService;
  settingsService: SettingsService;
  eventBus: AppEventBus;
  logger: StructuredLogger;
}

async function parseJsonBody(c: Context): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 'Invalid JSON request body', 400);
  }
}

export function createApiApp(services: AppServices): Hono {
  const app = new Hono();

  app.use(
    '/api/*',
    cors({
      origin: (origin) => {
        if (!origin) return '*';
        if (
          origin.startsWith('http://localhost:') ||
          origin.startsWith('http://127.0.0.1:') ||
          origin.startsWith('file://')
        ) {
          return origin;
        }
        return '';
      },
      allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Content-Type'],
    })
  );

  app.onError((err, c) => {
    if (err instanceof DomainError) {
      return c.json(
        { error: { code: err.code, message: err.message, details: err.details } },
        err.statusCode as 400
      );
    }
    services.logger.error('api.unhandled_error', {
      message: err instanceof Error ? err.message : String(err),
    });
    return c.json(
      {
        error: {
          code: ERROR_CODES.INTERNAL_ERROR,
          message: err instanceof Error ? err.message : 'Internal server error',
        },
      },
      500
    );
  });

  app.get('/api/health', (c) => {
    const s = services.settingsService.get();
    return c.json({ data: { status: 'ok', port: s.active_api_port, dbPath: s.db_path } });
  });

  // Repositories
  app.get('/api/repositories', (c) => {
    const activePty = services.ptyService.getActiveRepoIds();
    return c.json({ data: services.repoService.list(activePty) });
  });

  app.post('/api/repositories', async (c) => {
    const body = await parseJsonBody(c);
    const repo = services.repoService.create(body);
    services.eventBus.emitDataChanged({ entity: 'repository', action: 'created', repository_id: repo.id });
    return c.json({ data: repo }, 201);
  });

  app.patch('/api/repositories/:id', async (c) => {
    const body = await parseJsonBody(c);
    const repo = services.repoService.update(c.req.param('id'), body);
    services.eventBus.emitDataChanged({ entity: 'repository', action: 'updated', repository_id: repo.id });
    return c.json({ data: repo });
  });

  app.delete('/api/repositories/:id', (c) => {
    const id = c.req.param('id');
    services.repoService.delete(id);
    services.eventBus.emitDataChanged({ entity: 'repository', action: 'deleted', repository_id: id });
    return c.json({ data: { deleted: true } });
  });

  app.post('/api/repositories/:id/scan', async (c) => {
    const id = c.req.param('id');
    const result = await services.scannerService.scanRepository(id);
    services.eventBus.emitDataChanged({ entity: 'scan', action: 'scanned', repository_id: id });
    return c.json({ data: result });
  });

  app.get('/api/repositories/:id/mappings', (c) => {
    return c.json({ data: services.repoService.listMappings(c.req.param('id')) });
  });

  app.put('/api/repositories/:id/mappings', async (c) => {
    const id = c.req.param('id');
    const body = await parseJsonBody(c);
    const mappings = services.repoService.replaceMappings(id, body);
    services.eventBus.emitDataChanged({ entity: 'folder_mapping', action: 'updated', repository_id: id });
    return c.json({ data: mappings });
  });

  app.get('/api/repositories/:id/files', (c) => {
    const id = c.req.param('id');
    const category = c.req.query('category');
    const search = c.req.query('search');
    return c.json({ data: services.repoService.listCachedFiles(id, { category, search }) });
  });

  // Milestones
  app.get('/api/milestones', (c) => {
    const repoId = c.req.query('repository_id') || undefined;
    return c.json({ data: services.milestoneService.list(repoId) });
  });

  app.get('/api/milestones/:id', (c) => {
    return c.json({ data: services.milestoneService.getById(c.req.param('id')) });
  });

  app.post('/api/milestones', async (c) => {
    const body = await parseJsonBody(c);
    const ms = services.milestoneService.create(body);
    services.eventBus.emitDataChanged({
      entity: 'milestone',
      action: 'created',
      repository_id: ms.repository_id,
      milestone_id: ms.id,
    });
    return c.json({ data: ms }, 201);
  });

  app.patch('/api/milestones/:id', async (c) => {
    const body = await parseJsonBody(c);
    const ms = services.milestoneService.update(c.req.param('id'), body);
    services.eventBus.emitDataChanged({
      entity: 'milestone',
      action: 'updated',
      repository_id: ms.repository_id,
      milestone_id: ms.id,
    });
    return c.json({ data: ms });
  });

  app.delete('/api/milestones/:id', (c) => {
    const id = c.req.param('id');
    const ms = services.milestoneService.getById(id);
    services.milestoneService.delete(id);
    services.eventBus.emitDataChanged({
      entity: 'milestone',
      action: 'deleted',
      repository_id: ms.repository_id,
      milestone_id: id,
    });
    return c.json({ data: { deleted: true } });
  });

  app.get('/api/milestones/:id/stages', (c) => {
    return c.json({ data: services.milestoneService.getStageStatuses(c.req.param('id')) });
  });

  // Per-Milestone Workflow Stage Overrides (D-031, FR-08)
  app.get('/api/milestones/:id/workflow-stages', (c) => {
    return c.json({ data: services.workflowStageService.getMilestoneConfig(c.req.param('id')) });
  });

  app.post('/api/milestones/:id/workflow-stages/override', (c) => {
    const milestoneId = c.req.param('id');
    const config = services.workflowStageService.enableMilestoneOverride(milestoneId);
    services.eventBus.emitDataChanged({
      entity: 'workflow_stage',
      action: 'created',
      milestone_id: milestoneId,
    });
    return c.json({ data: config });
  });

  app.delete('/api/milestones/:id/workflow-stages/override', (c) => {
    const milestoneId = c.req.param('id');
    const config = services.workflowStageService.resetMilestoneOverride(milestoneId);
    services.eventBus.emitDataChanged({
      entity: 'workflow_stage',
      action: 'deleted',
      milestone_id: milestoneId,
    });
    return c.json({ data: config });
  });

  app.post('/api/milestones/:id/workflow-stages', async (c) => {
    const milestoneId = c.req.param('id');
    const body = await parseJsonBody(c);
    const stage = services.workflowStageService.createForMilestone(milestoneId, body);
    services.eventBus.emitDataChanged({
      entity: 'workflow_stage',
      action: 'created',
      milestone_id: milestoneId,
    });
    return c.json({ data: stage }, 201);
  });

  app.put('/api/milestones/:id/workflow-stages/reorder', async (c) => {
    const milestoneId = c.req.param('id');
    const body = await parseJsonBody(c);
    const stages = services.workflowStageService.reorderForMilestone(milestoneId, body);
    services.eventBus.emitDataChanged({
      entity: 'workflow_stage',
      action: 'reordered',
      milestone_id: milestoneId,
    });
    return c.json({ data: stages });
  });

  app.patch('/api/milestones/:id/workflow-stages/:stageId', async (c) => {
    const milestoneId = c.req.param('id');
    const body = await parseJsonBody(c);
    const stage = services.workflowStageService.updateForMilestone(
      milestoneId,
      c.req.param('stageId'),
      body
    );
    services.eventBus.emitDataChanged({
      entity: 'workflow_stage',
      action: 'updated',
      milestone_id: milestoneId,
    });
    return c.json({ data: stage });
  });

  app.delete('/api/milestones/:id/workflow-stages/:stageId', (c) => {
    const milestoneId = c.req.param('id');
    services.workflowStageService.deleteForMilestone(milestoneId, c.req.param('stageId'));
    services.eventBus.emitDataChanged({
      entity: 'workflow_stage',
      action: 'deleted',
      milestone_id: milestoneId,
    });
    return c.json({ data: { deleted: true } });
  });

  // Tasks
  app.get('/api/tasks', (c) => {
    const tasks = services.taskService.list({
      repository_id: c.req.query('repository_id') || undefined,
      milestone_id: c.req.query('milestone_id') || undefined,
      status: (c.req.query('status') as TaskStatus | undefined) || undefined,
      task_type: (c.req.query('task_type') as TaskType | undefined) || undefined,
      priority: (c.req.query('priority') as TaskPriority | undefined) || undefined,
      search: c.req.query('search') || undefined,
    });
    return c.json({ data: tasks });
  });

  app.post('/api/tasks', async (c) => {
    const body = await parseJsonBody(c);
    const task = services.taskService.create(body);
    services.eventBus.emitDataChanged({
      entity: 'task',
      action: 'created',
      repository_id: task.repository_id,
      milestone_id: task.milestone_id,
      task_id: task.id,
    });
    return c.json({ data: task }, 201);
  });

  app.patch('/api/tasks/:id', async (c) => {
    const body = await parseJsonBody(c);
    const task = services.taskService.update(c.req.param('id'), body);
    services.eventBus.emitDataChanged({
      entity: 'task',
      action: 'updated',
      repository_id: task.repository_id,
      milestone_id: task.milestone_id,
      task_id: task.id,
    });
    return c.json({ data: task });
  });

  app.delete('/api/tasks/:id', (c) => {
    const id = c.req.param('id');
    const existing = services.taskService.getById(id);
    services.taskService.delete(id);
    services.eventBus.emitDataChanged({
      entity: 'task',
      action: 'deleted',
      repository_id: existing.repository_id,
      milestone_id: existing.milestone_id,
      task_id: id,
    });
    return c.json({ data: { deleted: true } });
  });

  // Configurable Workflow Stages
  app.get('/api/workflow-stages', (c) => {
    return c.json({ data: services.workflowStageService.list() });
  });

  app.post('/api/workflow-stages', async (c) => {
    const body = await parseJsonBody(c);
    const stage = services.workflowStageService.create(body);
    services.eventBus.emitDataChanged({ entity: 'workflow_stage', action: 'created' });
    return c.json({ data: stage }, 201);
  });

  app.patch('/api/workflow-stages/:id', async (c) => {
    const body = await parseJsonBody(c);
    const stage = services.workflowStageService.update(c.req.param('id'), body);
    services.eventBus.emitDataChanged({ entity: 'workflow_stage', action: 'updated' });
    return c.json({ data: stage });
  });

  app.put('/api/workflow-stages/reorder', async (c) => {
    const body = await parseJsonBody(c);
    const stages = services.workflowStageService.reorder(body);
    services.eventBus.emitDataChanged({ entity: 'workflow_stage', action: 'reordered' });
    return c.json({ data: stages });
  });

  app.delete('/api/workflow-stages/:id', (c) => {
    services.workflowStageService.delete(c.req.param('id'));
    services.eventBus.emitDataChanged({ entity: 'workflow_stage', action: 'deleted' });
    return c.json({ data: { deleted: true } });
  });

  // Workflow Session Completion Callback (FR-10, D-026)
  app.post('/api/workflow-sessions/:id/complete', async (c) => {
    const sessionId = c.req.param('id');
    const rawText = (await c.req.text()).trim();
    let rawBody: unknown = {};
    if (rawText.length > 0) {
      try {
        rawBody = JSON.parse(rawText);
      } catch {
        throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 'Invalid JSON request body', 400);
      }
    }
    const parsed = CompleteWorkflowSessionSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new DomainError(
        ERROR_CODES.VALIDATION_ERROR,
        'Invalid completion payload',
        400,
        parsed.error.flatten()
      );
    }
    const { session, scanResult } = await services.ptyService.completeFromCallback(
      sessionId,
      parsed.data.status
    );

    services.eventBus.emitWorkflowCompleted({
      session_id: session.id,
      repository_id: session.repository_id,
      milestone_id: session.milestone_id,
      stage_id: session.stage_id,
      scan_result: scanResult,
    });
    services.eventBus.emitDataChanged({
      entity: 'scan',
      action: 'scanned',
      repository_id: session.repository_id,
      milestone_id: session.milestone_id,
    });

    return c.json({ data: { closed: true, session, scanResult } });
  });

  // MR-Style Git Diff Review & Isolated Selective Commit (FR-15, FR-16)
  app.get('/api/milestones/:id/git-review', async (c) => {
    const review = await services.gitService.getMilestoneGitReview(c.req.param('id'));
    return c.json({ data: review });
  });

  app.post('/api/milestones/:id/git-commit', async (c) => {
    const milestoneId = c.req.param('id');
    const body = await parseJsonBody(c);
    const result = await services.gitService.commitSelectedFiles(milestoneId, body);
    const ms = services.milestoneService.getById(milestoneId);
    services.eventBus.emitDataChanged({
      entity: 'task',
      action: 'updated',
      repository_id: ms.repository_id,
      milestone_id: milestoneId,
    });
    return c.json({ data: result });
  });

  // Settings
  app.get('/api/settings', (c) => {
    return c.json({ data: services.settingsService.get() });
  });

  app.patch('/api/settings', async (c) => {
    const body = await parseJsonBody(c);
    const updated = services.settingsService.update(body);
    services.eventBus.emitDataChanged({ entity: 'settings', action: 'updated' });
    return c.json({ data: updated });
  });

  return app;
}

export interface RunningApiServer {
  port: number;
  close: () => Promise<void>;
}

/**
 * Starts the embedded HTTP REST server bound STRICTLY to 127.0.0.1 (BR-15).
 */
export async function startLocalApiServer(
  services: AppServices,
  port: number
): Promise<RunningApiServer> {
  const app = createApiApp(services);

  return new Promise<RunningApiServer>((resolve, reject) => {
    const server = serve(
      {
        fetch: app.fetch,
        hostname: '127.0.0.1',
        port,
      },
      (info) => {
        services.settingsService.setRuntimeApiStatus(info.port, null);
        services.logger.info('api.started', { host: '127.0.0.1', port: info.port });
        resolve({
          port: info.port,
          close: () =>
            new Promise<void>((res) => {
              const httpServer = server as unknown as Server;
              httpServer.closeAllConnections?.();
              httpServer.close(() => res());
            }),
        });
      }
    );

    (server as unknown as Server).on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE') {
        const msg = `Local API port ${port} is already in use. Update the port in Settings.`;
        services.settingsService.setRuntimeApiStatus(port, msg);
        services.logger.error('api.port_in_use', { port });
        reject(new DomainError(ERROR_CODES.API_PORT_IN_USE, msg, 500));
      } else {
        reject(err);
      }
    });
  });
}

/**
 * Starts the embedded HTTP REST server on preferredPort, falling back to an
 * OS-assigned ephemeral 127.0.0.1 port if preferredPort is already in use so
 * the Settings UI stays reachable and can display api_port_error.
 */
export async function startLocalApiServerWithFallback(
  services: AppServices,
  preferredPort: number
): Promise<RunningApiServer> {
  try {
    return await startLocalApiServer(services, preferredPort);
  } catch (err) {
    if (
      err instanceof DomainError &&
      err.code === ERROR_CODES.API_PORT_IN_USE &&
      preferredPort !== 0
    ) {
      const fallbackServer = await startLocalApiServer(services, 0);
      const warning = `Configured Local API port ${preferredPort} was already in use. Running temporarily on 127.0.0.1:${fallbackServer.port}. Update the port in Settings.`;
      services.settingsService.setRuntimeApiStatus(fallbackServer.port, warning);
      services.logger.warn('api.fallback_port', {
        preferredPort,
        fallbackPort: fallbackServer.port,
      });
      return fallbackServer;
    }
    throw err;
  }
}

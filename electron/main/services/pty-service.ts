import type Database from 'better-sqlite3';
import { accessSync, constants, existsSync } from 'fs';
import { basename } from 'path';
import { nanoid } from 'nanoid';
import {
  DomainError,
  ERROR_CODES,
  type PtyDataEvent,
  type PtyExitEvent,
  type ScanResult,
  type StartWorkflowSessionInput,
  type WorkflowSession,
} from '@shared/contracts';
import { isExistingDirectory } from '../utils/path-utils';
import type { MilestoneService } from './milestone-service';
import type { RepoService } from './repo-service';
import type { ScannerService } from './scanner-service';
import type { SettingsService } from './settings-service';
import type { WorkflowStageService } from './workflow-stage-service';

export interface PtyProcessLike {
  onData: (cb: (data: string) => void) => void;
  onExit: (cb: (ev: { exitCode: number; signal?: number }) => void) => void;
  write: (data: string) => void;
  resize: (cols: number, rows: number) => void;
  kill: (signal?: string) => void;
}

export type PtySpawner = (
  file: string,
  args: string[],
  options: {
    name: string;
    cols: number;
    rows: number;
    cwd: string;
    env: Record<string, string>;
    useConpty?: boolean;
  }
) => PtyProcessLike;

interface ActiveSessionEntry {
  session: WorkflowSession;
  pty: PtyProcessLike;
  closedByCallback: boolean;
}

interface SessionRow {
  id: string;
  repository_id: string;
  milestone_id: string;
  stage_id: string;
  cli_binary: string;
  status: WorkflowSession['status'];
  exit_code: number | null;
  started_at: string;
  ended_at: string | null;
}

function defaultBinaryCheck(binPath: string): boolean {
  try {
    if (!existsSync(binPath)) return false;
    accessSync(binPath, constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

export function buildCliArgs(cliBinary: string, resolvedCmd: string): string[] {
  const binName = basename(cliBinary).toLowerCase();
  if (binName === 'agy' || binName === 'agy.exe' || binName === 'agy.cmd') {
    return ['-i', resolvedCmd];
  }
  return [resolvedCmd];
}

export class PtyService {
  private readonly activeBySessionId = new Map<string, ActiveSessionEntry>();
  private readonly activeSessionIdByRepo = new Map<string, string>();
  private readonly callbackClosedIds = new Set<string>();
  private readonly dataListeners = new Set<(ev: PtyDataEvent) => void>();
  private readonly exitListeners = new Set<(ev: PtyExitEvent) => void>();

  constructor(
    private readonly db: Database.Database,
    private readonly repoService: RepoService,
    private readonly milestoneService: MilestoneService,
    private readonly stageService: WorkflowStageService,
    private readonly settingsService: SettingsService,
    private readonly scannerService: ScannerService,
    private readonly spawner?: PtySpawner,
    private readonly isBinaryExecutable: (bin: string) => boolean = defaultBinaryCheck
  ) {}

  onData(cb: (ev: PtyDataEvent) => void): () => void {
    this.dataListeners.add(cb);
    return () => this.dataListeners.delete(cb);
  }

  onExit(cb: (ev: PtyExitEvent) => void): () => void {
    this.exitListeners.add(cb);
    return () => this.exitListeners.delete(cb);
  }

  getActiveRepoIds(): Set<string> {
    return new Set(this.activeSessionIdByRepo.keys());
  }

  getActiveSessions(): WorkflowSession[] {
    return Array.from(this.activeBySessionId.values()).map((entry) => entry.session);
  }

  async startWorkflowSession(input: StartWorkflowSessionInput): Promise<WorkflowSession> {
    const repo = this.repoService.getById(input.repositoryId);
    const milestone = this.milestoneService.getById(input.milestoneId);
    const stage = this.stageService.getEffectiveStageById(milestone.id, input.stageId);

    if (milestone.repository_id !== repo.id) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 'Milestone does not belong to repository', 400);
    }

    // Max 1 active PTY per repository (BR-13)
    if (this.activeSessionIdByRepo.has(repo.id)) {
      throw new DomainError(
        ERROR_CODES.PTY_SESSION_ACTIVE,
        `An active terminal session is already running for repository '${repo.name}'`,
        409
      );
    }

    const settings = this.settingsService.get();
    const cliBinary = settings.cli_binary_path;
    if (!this.isBinaryExecutable(cliBinary)) {
      throw new DomainError(
        ERROR_CODES.CLI_BINARY_NOT_FOUND,
        `Configured AI CLI binary is not found or not executable: ${cliBinary}`,
        422
      );
    }

    if (!isExistingDirectory(repo.root_path)) {
      throw new DomainError(
        ERROR_CODES.REPO_PATH_MISSING,
        `Repository directory does not exist on disk: ${repo.root_path}`,
        422
      );
    }

    const sessionId = nanoid();
    const now = new Date().toISOString();
    const session: WorkflowSession = {
      id: sessionId,
      repository_id: repo.id,
      milestone_id: milestone.id,
      stage_id: stage.id,
      cli_binary: cliBinary,
      status: 'running',
      exit_code: null,
      started_at: now,
      ended_at: null,
    };

    this.db
      .prepare(
        `
        INSERT INTO workflow_sessions (id, repository_id, milestone_id, stage_id, cli_binary, status, exit_code, started_at, ended_at)
        VALUES (?, ?, ?, ?, ?, 'running', NULL, ?, NULL)
        `
      )
      .run(session.id, session.repository_id, session.milestone_id, session.stage_id, session.cli_binary, now);

    const resolvedCmd = stage.skill_command.replaceAll('{{slug}}', milestone.slug);
    const apiUrl = `http://127.0.0.1:${settings.active_api_port}`;

    const env: Record<string, string> = {};
    for (const [k, v] of Object.entries(process.env)) {
      if (typeof v === 'string') env[k] = v;
    }
    env.RTM_API_URL = apiUrl;
    env.RTM_REPO_ID = repo.id;
    env.RTM_MILESTONE_ID = milestone.id;
    env.RTM_SESSION_ID = sessionId;
    env.RTM_SLUG = milestone.slug;
    env.TERM = 'xterm-256color';

    let ptyProc: PtyProcessLike;
    try {
      const spawnFn = this.spawner ?? (await this.loadNodePtySpawner());
      const cliArgs = buildCliArgs(cliBinary, resolvedCmd);
      ptyProc = spawnFn(cliBinary, cliArgs, {
        name: 'xterm-256color',
        cols: 120,
        rows: 32,
        cwd: repo.root_path,
        env,
      });
    } catch (err) {
      this.db
        .prepare("UPDATE workflow_sessions SET status = 'failed', ended_at = ? WHERE id = ?")
        .run(new Date().toISOString(), sessionId);
      throw err;
    }

    const entry: ActiveSessionEntry = {
      session,
      pty: ptyProc,
      closedByCallback: false,
    };
    this.activeBySessionId.set(sessionId, entry);
    this.activeSessionIdByRepo.set(repo.id, sessionId);

    ptyProc.onData((data) => {
      for (const listener of this.dataListeners) {
        listener({ session_id: sessionId, data });
      }
    });

    ptyProc.onExit(({ exitCode, signal }) => {
      const current = this.activeBySessionId.get(sessionId);
      const closedByCallback =
        this.callbackClosedIds.delete(sessionId) || (current?.closedByCallback ?? false);
      this.activeBySessionId.delete(sessionId);
      if (this.activeSessionIdByRepo.get(repo.id) === sessionId) {
        this.activeSessionIdByRepo.delete(repo.id);
      }

      const endedAt = new Date().toISOString();
      const nextStatus: WorkflowSession['status'] = closedByCallback
        ? 'completed'
        : exitCode === 0
          ? 'completed'
          : 'failed';

      this.db
        .prepare(
          `
          UPDATE workflow_sessions
          SET status = CASE WHEN status = 'running' THEN ? ELSE status END,
              exit_code = ?,
              ended_at = COALESCE(ended_at, ?)
          WHERE id = ?
          `
        )
        .run(nextStatus, exitCode, endedAt, sessionId);

      for (const listener of this.exitListeners) {
        listener({
          session_id: sessionId,
          repository_id: repo.id,
          milestone_id: milestone.id,
          exit_code: exitCode,
          signal,
          closed_by_callback: closedByCallback,
        });
      }
    });

    return session;
  }

  write(sessionId: string, data: string): void {
    this.activeBySessionId.get(sessionId)?.pty.write(data);
  }

  resize(sessionId: string, cols: number, rows: number): void {
    const safeCols = Math.max(20, Math.min(400, Math.floor(cols)));
    const safeRows = Math.max(5, Math.min(200, Math.floor(rows)));
    this.activeBySessionId.get(sessionId)?.pty.resize(safeCols, safeRows);
  }

  async completeFromCallback(
    sessionId: string,
    status: 'completed' | 'failed' = 'completed'
  ): Promise<{
    session: WorkflowSession;
    scanResult: ScanResult | null;
  }> {
    const row = this.db
      .prepare('SELECT * FROM workflow_sessions WHERE id = ?')
      .get(sessionId) as SessionRow | undefined;
    if (!row) {
      throw new DomainError(ERROR_CODES.NOT_FOUND, `Workflow session '${sessionId}' not found`, 404);
    }

    const active = this.activeBySessionId.get(sessionId);
    if (active) {
      this.callbackClosedIds.add(sessionId);
      active.closedByCallback = true;
      try {
        active.pty.kill();
      } catch {
        // Ignore if already exited
      }
      this.activeBySessionId.delete(sessionId);
      if (this.activeSessionIdByRepo.get(row.repository_id) === sessionId) {
        this.activeSessionIdByRepo.delete(row.repository_id);
      }
    }

    const endedAt = new Date().toISOString();
    const defaultExitCode = status === 'completed' ? 0 : 1;
    this.db
      .prepare(
        'UPDATE workflow_sessions SET status = ?, exit_code = COALESCE(exit_code, ?), ended_at = ? WHERE id = ?'
      )
      .run(status, defaultExitCode, endedAt, sessionId);

    let scanResult: ScanResult | null = null;
    try {
      scanResult = await this.scannerService.scanRepository(row.repository_id);
    } catch {
      scanResult = null;
    }

    const updated = this.db.prepare('SELECT * FROM workflow_sessions WHERE id = ?').get(sessionId) as SessionRow;
    return { session: updated, scanResult };
  }

  async closeAndRescan(sessionId: string): Promise<ScanResult | null> {
    const row = this.db
      .prepare('SELECT * FROM workflow_sessions WHERE id = ?')
      .get(sessionId) as SessionRow | undefined;
    if (!row) {
      throw new DomainError(ERROR_CODES.NOT_FOUND, `Workflow session '${sessionId}' not found`, 404);
    }

    const active = this.activeBySessionId.get(sessionId);
    if (active) {
      this.callbackClosedIds.add(sessionId);
      active.closedByCallback = true;
      try {
        active.pty.kill();
      } catch {
        // Ignore
      }
      this.activeBySessionId.delete(sessionId);
      if (this.activeSessionIdByRepo.get(row.repository_id) === sessionId) {
        this.activeSessionIdByRepo.delete(row.repository_id);
      }
    }

    const endedAt = new Date().toISOString();
    this.db
      .prepare(
        "UPDATE workflow_sessions SET status = CASE WHEN status = 'running' THEN 'closed_manual' ELSE status END, ended_at = COALESCE(ended_at, ?) WHERE id = ?"
      )
      .run(endedAt, sessionId);

    return this.scannerService.scanRepository(row.repository_id);
  }

  killAll(): void {
    for (const [sid, entry] of this.activeBySessionId.entries()) {
      try {
        entry.pty.kill();
      } catch {
        // Ignore
      }
      this.activeBySessionId.delete(sid);
    }
    this.activeSessionIdByRepo.clear();
  }

  private async loadNodePtySpawner(): Promise<PtySpawner> {
    const nodePty = await import('node-pty');
    return (file, args, options) => nodePty.spawn(file, args, options);
  }
}

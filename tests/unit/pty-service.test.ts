import { mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ERROR_CODES } from '@shared/contracts';
import { openDatabase, type DatabaseContext } from '../../electron/main/db/connection';
import { MilestoneService } from '../../electron/main/services/milestone-service';
import { PtyService, type PtyProcessLike } from '../../electron/main/services/pty-service';
import { RepoService } from '../../electron/main/services/repo-service';
import { ScannerService } from '../../electron/main/services/scanner-service';
import { SettingsService } from '../../electron/main/services/settings-service';
import { WorkflowStageService } from '../../electron/main/services/workflow-stage-service';

describe('PtyService (T-08)', () => {
  let ctx: DatabaseContext;
  let tempDir: string;
  let repoService: RepoService;
  let milestoneService: MilestoneService;
  let stageService: WorkflowStageService;
  let settingsService: SettingsService;
  let scannerService: ScannerService;

  beforeEach(() => {
    ctx = openDatabase(':memory:');
    tempDir = mkdtempSync(join(tmpdir(), 'rtm-pty-'));
    repoService = new RepoService(ctx.db);
    stageService = new WorkflowStageService(ctx.db);
    milestoneService = new MilestoneService(ctx.db, repoService, stageService);
    settingsService = new SettingsService(ctx.db, ':memory:');
    scannerService = new ScannerService(ctx.db, repoService, milestoneService);
  });

  afterEach(() => {
    ctx.close();
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('injects RTM_* env vars, enforces max 1 PTY per repo, and auto-closes + rescans on completion callback', async () => {
    const repo = repoService.create({ root_path: tempDir });
    const ms = milestoneService.create({ repository_id: repo.id, title: 'Auth', slug: 'auth', milestone_type: 'workflow' });
    const stage = stageService.list()[0];

    let capturedEnv: Record<string, string> = {};
    let capturedArgs: string[] = [];
    let exitHandler: ((ev: { exitCode: number }) => void) | null = null;
    const killMock = vi.fn();

    const ptyService = new PtyService(
      ctx.db,
      repoService,
      milestoneService,
      stageService,
      settingsService,
      scannerService,
      (_file, args, opts): PtyProcessLike => {
        capturedArgs = args;
        capturedEnv = opts.env;
        return {
          onData: () => {},
          onExit: (cb) => {
            exitHandler = cb;
          },
          write: () => {},
          resize: () => {},
          kill: killMock,
        };
      },
      () => true
    );

    const session = await ptyService.startWorkflowSession({
      repositoryId: repo.id,
      milestoneId: ms.id,
      stageId: stage.id,
    });

    expect(capturedArgs).toEqual(['-i', '/rtm-discover auth']);
    expect(capturedEnv.RTM_API_URL).toBe('http://127.0.0.1:43123');
    expect(capturedEnv.RTM_REPO_ID).toBe(repo.id);
    expect(capturedEnv.RTM_MILESTONE_ID).toBe(ms.id);
    expect(capturedEnv.RTM_SESSION_ID).toBe(session.id);
    expect(capturedEnv.RTM_SLUG).toBe('auth');

    // Second concurrent launch in same repo is blocked (BR-13)
    await expect(
      ptyService.startWorkflowSession({
        repositoryId: repo.id,
        milestoneId: ms.id,
        stageId: stage.id,
      })
    ).rejects.toMatchObject({ code: ERROR_CODES.PTY_SESSION_ACTIVE });

    // Callback closes PTY and triggers Lazy-Rescan
    const completed = await ptyService.completeFromCallback(session.id);
    expect(killMock).toHaveBeenCalledTimes(1);
    expect(completed.session.status).toBe('completed');
    expect(completed.scanResult?.status).toBe('ok');
    expect(ptyService.getActiveSessions()).toHaveLength(0);

    // Non-zero exit path check
    const s2 = await ptyService.startWorkflowSession({
      repositoryId: repo.id,
      milestoneId: ms.id,
      stageId: stage.id,
    });
    const exitEvents: Array<{ exit_code: number; closed_by_callback: boolean }> = [];
    ptyService.onExit((ev) => exitEvents.push(ev));
    exitHandler!({ exitCode: 1 });
    expect(exitEvents[0]).toMatchObject({ exit_code: 1, closed_by_callback: false });
    expect(ptyService.getActiveSessions()).toHaveLength(0);
    expect(s2.id).toHaveLength(21);
  });

  it('tracks closed_by_callback when onExit fires asynchronously and honors failed callback status', async () => {
    const repo = repoService.create({ root_path: tempDir });
    const ms = milestoneService.create({ repository_id: repo.id, title: 'Cb', slug: 'cb', milestone_type: 'workflow' });
    const stage = stageService.list()[0];

    let exitHandler: ((ev: { exitCode: number }) => void) | null = null;
    const ptyService = new PtyService(
      ctx.db,
      repoService,
      milestoneService,
      stageService,
      settingsService,
      scannerService,
      (): PtyProcessLike => ({
        onData: () => {},
        onExit: (cb) => {
          exitHandler = cb;
        },
        write: () => {},
        resize: () => {},
        kill: () => {},
      }),
      () => true
    );

    const exitEvents: Array<{ session_id: string; closed_by_callback: boolean }> = [];
    ptyService.onExit((ev) => exitEvents.push(ev));

    const s1 = await ptyService.startWorkflowSession({
      repositoryId: repo.id,
      milestoneId: ms.id,
      stageId: stage.id,
    });
    const completed = await ptyService.completeFromCallback(s1.id, 'completed');
    expect(completed.session.status).toBe('completed');
    exitHandler!({ exitCode: 0 });
    expect(exitEvents[0]).toMatchObject({ session_id: s1.id, closed_by_callback: true });

    const s2 = await ptyService.startWorkflowSession({
      repositoryId: repo.id,
      milestoneId: ms.id,
      stageId: stage.id,
    });
    const failed = await ptyService.completeFromCallback(s2.id, 'failed');
    expect(failed.session.status).toBe('failed');
    expect(failed.session.exit_code).toBe(1);
    exitHandler!({ exitCode: 1 });
    expect(exitEvents[1]).toMatchObject({ session_id: s2.id, closed_by_callback: true });
  });

  it('passes prompt positionally for non-agy CLIs', async () => {
    const repo = repoService.create({ root_path: tempDir });
    const ms = milestoneService.create({ repository_id: repo.id, title: 'Other', slug: 'other', milestone_type: 'workflow' });
    const stage = stageService.list()[0];
    settingsService.update({ cli_binary_path: '/usr/local/bin/claude' });

    let capturedArgs: string[] = [];
    const ptyService = new PtyService(
      ctx.db,
      repoService,
      milestoneService,
      stageService,
      settingsService,
      scannerService,
      (_file, args): PtyProcessLike => {
        capturedArgs = args;
        return {
          onData: () => {},
          onExit: () => {},
          write: () => {},
          resize: () => {},
          kill: () => {},
        };
      },
      () => true
    );

    await ptyService.startWorkflowSession({
      repositoryId: repo.id,
      milestoneId: ms.id,
      stageId: stage.id,
    });
    expect(capturedArgs).toEqual(['/rtm-discover other']);
  });
});

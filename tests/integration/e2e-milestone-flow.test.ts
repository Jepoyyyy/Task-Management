import { execFileSync } from 'child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApiApp, type AppServices } from '../../electron/main/api/server';
import { openDatabase, type DatabaseContext } from '../../electron/main/db/connection';
import { AppEventBus } from '../../electron/main/events/event-bus';
import { GitService } from '../../electron/main/services/git-service';
import { MilestoneService } from '../../electron/main/services/milestone-service';
import { PtyService, type PtyProcessLike } from '../../electron/main/services/pty-service';
import { RepoService } from '../../electron/main/services/repo-service';
import { ScannerService } from '../../electron/main/services/scanner-service';
import { SettingsService } from '../../electron/main/services/settings-service';
import { TaskService } from '../../electron/main/services/task-service';
import { WorkflowStageService } from '../../electron/main/services/workflow-stage-service';
import { StructuredLogger } from '../../electron/main/utils/logger';

function git(cwd: string, args: string[]): string {
  return execFileSync('/usr/bin/git', args, { cwd, encoding: 'utf-8' }).trim();
}

describe('E2E Milestone Lifecycle Smoke Flow (T-21, D-029)', () => {
  let ctx: DatabaseContext;
  let repoDir: string;
  let services: AppServices;

  beforeEach(() => {
    ctx = openDatabase(':memory:');
    repoDir = mkdtempSync(join(tmpdir(), 'rtm-e2e-'));

    git(repoDir, ['init', '-b', 'main']);
    git(repoDir, ['config', 'user.name', 'Kanselir']);
    git(repoDir, ['config', 'user.email', 'kanselir@local']);

    mkdirSync(join(repoDir, 'src'), { recursive: true });
    mkdirSync(join(repoDir, 'docs', 'workflows', 'billing-v1'), { recursive: true });
    writeFileSync(join(repoDir, 'src', 'invoice.ts'), 'export const total = 0;\n');
    writeFileSync(join(repoDir, 'src', 'unrelated.ts'), 'export const keep = 1;\n');
    writeFileSync(
      join(repoDir, 'docs', 'workflows', 'billing-v1', '04-tasks.md'),
      '- [ ] `T-01`: Draft invoice spec\n'
    );
    git(repoDir, ['add', '.']);
    git(repoDir, ['commit', '-m', 'chore: init repo']);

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
      scannerService,
      (): PtyProcessLike => ({
        onData: () => {},
        onExit: () => {},
        write: () => {},
        resize: () => {},
        kill: () => {},
      }),
      () => true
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
    rmSync(repoDir, { recursive: true, force: true });
  });

  it('completes Add Repo -> Lazy Scan -> Coding Task -> PTY Workflow Callback -> MR Git Diff -> Isolated Commit -> Done', async () => {
    const app = createApiApp(services);
    const completedEvents: string[] = [];
    services.eventBus.onWorkflowCompleted((ev) => completedEvents.push(ev.session_id));

    // 1. Add Repository (NO upfront scan)
    const r1 = await app.request('/api/repositories', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ root_path: repoDir, name: 'BillingApp' }),
    });
    expect(r1.status).toBe(201);
    const { data: repo } = (await r1.json()) as { data: { id: string; last_scanned_at: string | null } };
    expect(repo.last_scanned_at).toBeNull();

    // 2. Lazy Auto-Scan imports 04-tasks.md -> creates workflow milestone billing-v1
    const scanRes = await app.request(`/api/repositories/${repo.id}/scan`, { method: 'POST' });
    expect(scanRes.status).toBe(200);
    const { data: msList } = (await (
      await app.request(`/api/milestones?repository_id=${repo.id}`)
    ).json()) as { data: Array<{ id: string; slug: string; total_tasks: number }> };
    const billingMs = msList.find((m) => m.slug === 'billing-v1')!;
    expect(billingMs.total_tasks).toBe(1);

    // 3. Create Coding Task pointing to src/invoice.ts
    const taskRes = await app.request('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        repository_id: repo.id,
        milestone_id: billingMs.id,
        title: 'Calculate invoice tax',
        task_type: 'coding',
        target_path: 'src/invoice.ts',
        priority: 'high',
      }),
    });
    expect(taskRes.status).toBe(201);
    const { data: codingTask } = (await taskRes.json()) as { data: { id: string; task_index: string } };

    // 4. Start Embedded PTY Workflow Stage -> simulated agent writes 01-discovery-log.md -> calls completion callback
    const stage0 = services.workflowStageService.list()[0];
    const session = await services.ptyService.startWorkflowSession({
      repositoryId: repo.id,
      milestoneId: billingMs.id,
      stageId: stage0.id,
    });
    writeFileSync(join(repoDir, 'docs', 'workflows', 'billing-v1', '01-discovery-log.md'), '# Discovery\n');

    const cbRes = await app.request(`/api/workflow-sessions/${session.id}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'completed' }),
    });
    expect(cbRes.status).toBe(200);
    expect(completedEvents).toEqual([session.id]);

    // Verify stage 0 now reports artifact_found
    const stagesRes = (await (
      await app.request(`/api/milestones/${billingMs.id}/stages`)
    ).json()) as { data: Array<{ stage_key: string; artifact_exists: boolean }> };
    expect(stagesRes.data[0].artifact_exists).toBe(true);

    // 5. Modify src/invoice.ts AND pre-stage unrelated file src/unrelated.ts externally
    writeFileSync(join(repoDir, 'src', 'invoice.ts'), 'export const total = 110;\n');
    writeFileSync(join(repoDir, 'src', 'unrelated.ts'), 'export const keep = 2;\n');
    git(repoDir, ['add', 'src/unrelated.ts']);

    // 6. Inspect MR-Style Git Review
    const reviewRes = (await (
      await app.request(`/api/milestones/${billingMs.id}/git-review`)
    ).json()) as {
      data: {
        roots: Array<{
          task_groups: Array<{ task_id: string; files: Array<{ relative_path: string }> }>;
        }>;
      };
    };
    expect(reviewRes.data.roots[0].task_groups[0].task_id).toBe(codingTask.id);
    expect(reviewRes.data.roots[0].task_groups[0].files[0].relative_path).toBe('src/invoice.ts');

    // 7. Execute isolated selective commit for src/invoice.ts + opt-in mark Done
    const commitRes = await app.request(`/api/milestones/${billingMs.id}/git-commit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        git_root: repoDir,
        files: ['src/invoice.ts'],
        message: 'feat(billing): compute invoice tax',
        mark_task_ids_done: [codingTask.id],
      }),
    });
    expect(commitRes.status).toBe(200);
    expect(services.taskService.getById(codingTask.id).status).toBe('done');
    // Unrelated pre-staged file MUST remain staged and NOT committed!
    expect(git(repoDir, ['diff', '--cached', '--name-only'])).toBe('src/unrelated.ts');
  });
});

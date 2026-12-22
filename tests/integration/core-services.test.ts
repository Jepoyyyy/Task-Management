import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ERROR_CODES } from '@shared/contracts';
import { openDatabase, type DatabaseContext } from '../../electron/main/db/connection';
import { MilestoneService } from '../../electron/main/services/milestone-service';
import { RepoService } from '../../electron/main/services/repo-service';
import { SettingsService } from '../../electron/main/services/settings-service';
import { TaskService } from '../../electron/main/services/task-service';
import { WorkflowStageService } from '../../electron/main/services/workflow-stage-service';

describe('Core Domain Services (T-06)', () => {
  let ctx: DatabaseContext;
  let tempDir: string;
  let externalDir: string;
  let repoService: RepoService;
  let stageService: WorkflowStageService;
  let milestoneService: MilestoneService;
  let taskService: TaskService;
  let settingsService: SettingsService;

  beforeEach(() => {
    ctx = openDatabase(':memory:');
    tempDir = mkdtempSync(join(tmpdir(), 'rtm-repo-'));
    externalDir = mkdtempSync(join(tmpdir(), 'rtm-ext-'));
    writeFileSync(join(tempDir, 'index.ts'), 'export const ok = true;\n');
    writeFileSync(join(externalDir, 'service.ts'), 'export const ext = true;\n');

    repoService = new RepoService(ctx.db);
    stageService = new WorkflowStageService(ctx.db);
    milestoneService = new MilestoneService(ctx.db, repoService, stageService);
    taskService = new TaskService(ctx.db, repoService, milestoneService);
    settingsService = new SettingsService(ctx.db, ':memory:');
  });

  afterEach(() => {
    ctx.close();
    rmSync(tempDir, { recursive: true, force: true });
    rmSync(externalDir, { recursive: true, force: true });
  });

  it('registers repository without scanning, rejects duplicates/missing paths, and deletes SQLite only', () => {
    const repo = repoService.create({ root_path: tempDir, name: 'MyProject' });
    expect(repo.id).toHaveLength(21);
    expect(repo.last_scanned_at).toBeNull();

    expect(() => repoService.create({ root_path: tempDir })).toThrowError(/already registered/i);
    expect(() => repoService.create({ root_path: join(tempDir, 'nonexistent') })).toThrowError(
      /does not exist/i
    );

    repoService.delete(repo.id);
    expect(repoService.list()).toHaveLength(0);
    expect(existsSync(join(tempDir, 'index.ts'))).toBe(true);
  });

  it('enforces strict Coding target_path (relative & external), default General milestone, and auto Milestone progress', () => {
    const repo = repoService.create({ root_path: tempDir });

    // Reject missing target_path on Coding task (BR-08)
    try {
      taskService.create({
        repository_id: repo.id,
        title: 'Invalid coding task',
        task_type: 'coding',
        target_path: 'missing.ts',
      });
      expect.unreachable('should reject missing coding target_path');
    } catch (err: unknown) {
      expect((err as { code?: string }).code).toBe(ERROR_CODES.CODING_PATH_NOT_FOUND);
    }

    // Relative target_path + automatic General fallback milestone
    const t1 = taskService.create({
      repository_id: repo.id,
      title: 'Implement index',
      task_type: 'coding',
      target_path: 'index.ts',
      priority: 'high',
    });
    expect(t1.status).toBe('todo');
    expect(t1.task_index).toBe('T-01');

    // External absolute target_path (D-007)
    const t2 = taskService.create({
      repository_id: repo.id,
      milestone_id: t1.milestone_id,
      title: 'Touch external service',
      task_type: 'coding',
      target_path: join(externalDir, 'service.ts'),
    });

    let ms = milestoneService.getById(t1.milestone_id);
    expect(ms.title).toBe('General');
    expect(ms.total_tasks).toBe(2);
    expect(ms.done_tasks).toBe(0);
    expect(ms.derived_status).toBe('active');

    // Free status transitions -> Completed when 100% done (BR-07, BR-09)
    taskService.update(t1.id, { status: 'done' });
    taskService.update(t2.id, { status: 'done' });
    ms = milestoneService.getById(t1.milestone_id);
    expect(ms.done_tasks).toBe(2);
    expect(ms.progress_pct).toBe(100);
    expect(ms.derived_status).toBe('completed');

    // All Repositories query returns repository_name badge
    const allTasks = taskService.list();
    expect(allTasks).toHaveLength(2);
    expect(allTasks[0].repository_name).toBe(repo.name);
  });

  it('supports configurable workflow_stages CRUD + atomic reorder and settings persistence', () => {
    const custom = stageService.create({
      stage_key: 'security-audit',
      name: 'Security Audit',
      skill_command: '/rtm-security {{slug}}',
      artifact_filename: '05b-security.md',
    });
    const all = stageService.list();
    expect(all).toHaveLength(9);

    const reversedIds = [...all].reverse().map((s) => s.id);
    const reordered = stageService.reorder({ ordered_ids: reversedIds });
    expect(reordered[0].id).toBe(custom.id);
    expect(reordered[0].sort_order).toBe(1);

    const updatedSettings = settingsService.update({ api_port: 44111, cli_binary_path: '/usr/bin/env' });
    expect(updatedSettings.api_port).toBe(44111);
    expect(updatedSettings.cli_binary_exists).toBe(true);
  });

  it('allocates monotonic T-XX task indices without duplicating after deletion', () => {
    const repo = repoService.create({ root_path: tempDir });
    const t1 = taskService.create({
      repository_id: repo.id,
      title: 'First task',
      task_type: 'coding',
      target_path: 'index.ts',
    });
    const t2 = taskService.create({
      repository_id: repo.id,
      milestone_id: t1.milestone_id,
      title: 'Second task',
      task_type: 'coding',
      target_path: 'index.ts',
    });
    expect(t1.task_index).toBe('T-01');
    expect(t2.task_index).toBe('T-02');

    taskService.delete(t1.id);

    const t3 = taskService.create({
      repository_id: repo.id,
      milestone_id: t1.milestone_id,
      title: 'Third task',
      task_type: 'coding',
      target_path: 'index.ts',
    });
    expect(t3.task_index).toBe('T-03');
  });

  it('supports per-milestone workflow stage overrides cloned from global with Reset to Global (D-031)', () => {
    const repo = repoService.create({ root_path: tempDir });
    const ms1 = milestoneService.create({ repository_id: repo.id, title: 'MS1', slug: 'ms1', milestone_type: 'workflow' });
    const ms2 = milestoneService.create({ repository_id: repo.id, title: 'MS2', slug: 'ms2', milestone_type: 'workflow' });

    // Initially both inherit global preset (8 stages)
    expect(stageService.getMilestoneConfig(ms1.id).is_overridden).toBe(false);
    expect(milestoneService.getStageStatuses(ms1.id)[0].source).toBe('global');

    // Clone & override MS1 only
    const enabled = stageService.enableMilestoneOverride(ms1.id);
    expect(enabled.is_overridden).toBe(true);
    expect(enabled.stages).toHaveLength(8);
    expect(milestoneService.getStageStatuses(ms1.id)[0].source).toBe('milestone');

    // Adding & editing in MS1 does not mutate Global or MS2
    const added = stageService.createForMilestone(ms1.id, {
      stage_key: 'qa-check',
      name: 'QA Check',
      skill_command: '/rtm-qa {{slug}}',
      artifact_filename: '05b-qa.md',
    });
    expect(stageService.getMilestoneConfig(ms1.id).stages).toHaveLength(9);
    expect(stageService.list()).toHaveLength(8);
    expect(stageService.getMilestoneConfig(ms2.id).stages).toHaveLength(8);

    // Effective lookup resolves milestone-specific stage ID
    expect(stageService.getEffectiveStageById(ms1.id, added.id).name).toBe('QA Check');

    // Reset reverts MS1 back to global
    const reset = stageService.resetMilestoneOverride(ms1.id);
    expect(reset.is_overridden).toBe(false);
    expect(reset.stages).toHaveLength(8);
    expect(milestoneService.getStageStatuses(ms1.id)[0].source).toBe('global');
  });
});

import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ERROR_CODES } from '@shared/contracts';
import { openDatabase, type DatabaseContext } from '../../electron/main/db/connection';
import { MilestoneService } from '../../electron/main/services/milestone-service';
import { RepoService } from '../../electron/main/services/repo-service';
import { ScannerService } from '../../electron/main/services/scanner-service';
import { TaskService } from '../../electron/main/services/task-service';
import { WorkflowStageService } from '../../electron/main/services/workflow-stage-service';

describe('ScannerService (T-07)', () => {
  let ctx: DatabaseContext;
  let tempDir: string;
  let repoService: RepoService;
  let milestoneService: MilestoneService;
  let taskService: TaskService;
  let scannerService: ScannerService;

  beforeEach(() => {
    ctx = openDatabase(':memory:');
    tempDir = mkdtempSync(join(tmpdir(), 'rtm-scan-'));

    mkdirSync(join(tempDir, 'assets'), { recursive: true });
    mkdirSync(join(tempDir, 'docs', 'workflows', 'auth-feature'), { recursive: true });
    mkdirSync(join(tempDir, 'src'), { recursive: true });
    mkdirSync(join(tempDir, '.agents'), { recursive: true });
    mkdirSync(join(tempDir, 'node_modules', 'ignored-pkg'), { recursive: true });

    writeFileSync(join(tempDir, 'src', 'app.ts'), 'export const x = 1;\n');
    writeFileSync(join(tempDir, 'node_modules', 'ignored-pkg', 'README.md'), '- [ ] Must be ignored\n');
    writeFileSync(
      join(tempDir, 'docs', 'workflows', 'auth-feature', '04-tasks.md'),
      '# Auth Tasks\n- [ ] `T-01`: Build login endpoint\n- [x] `T-02`: Add JWT helper\n'
    );

    repoService = new RepoService(ctx.db);
    const stageService = new WorkflowStageService(ctx.db);
    milestoneService = new MilestoneService(ctx.db, repoService, stageService);
    taskService = new TaskService(ctx.db, repoService, milestoneService);
    scannerService = new ScannerService(ctx.db, repoService, milestoneService);
  });

  afterEach(() => {
    ctx.close();
    rmSync(tempDir, { recursive: true, force: true });
  });

  it('auto-detects WorkSpace/docs categories, skips node_modules, imports MD tasks, preserves SQLite status on rescan, and flags removed sources & missing coding targets', async () => {
    const repo = repoService.create({ root_path: tempDir, name: 'ScanDemo' });
    const codingTask = taskService.create({
      repository_id: repo.id,
      title: 'Edit app.ts',
      task_type: 'coding',
      target_path: 'src/app.ts',
    });

    const mdPath = join(tempDir, 'docs', 'workflows', 'auth-feature', '04-tasks.md');
    const originalMd = readFileSync(mdPath, 'utf-8');

    // First scan
    const res1 = await scannerService.scanRepository(repo.id);
    expect(res1.status).toBe('ok');
    expect(res1.tasks_inserted).toBe(2);
    expect(res1.duration_ms).toBeLessThan(2000);
    // Read-only guarantee (BR-04)
    expect(readFileSync(mdPath, 'utf-8')).toBe(originalMd);

    const mappings = repoService.listMappings(repo.id);
    const categories = new Set(mappings.map((m) => m.category));
    expect(categories.has('workspace')).toBe(true);
    expect(categories.has('docs')).toBe(true);

    // Move T-01 to in_progress in SQLite
    const tasksAfter1 = taskService.list({ repository_id: repo.id });
    const t01 = tasksAfter1.find((t) => t.task_index === 'T-01')!;
    expect(t01.status).toBe('todo');
    taskService.update(t01.id, { status: 'in_progress' });

    // Remove T-02 line from .md, add >1 MB file, delete src/app.ts
    writeFileSync(mdPath, '# Auth Tasks\n- [x] `T-01`: Build login endpoint\n');
    writeFileSync(join(tempDir, 'docs', 'huge.md'), 'x'.repeat(1_100_000));
    rmSync(join(tempDir, 'src', 'app.ts'));

    // Second scan: SQLite MUST WIN (t01 remains in_progress), T-02 marked source_removed, codingTask marked target_missing, huge.md skipped
    const res2 = await scannerService.scanRepository(repo.id);
    expect(res2.tasks_inserted).toBe(0);
    expect(res2.tasks_marked_source_removed).toBe(1);
    expect(res2.tasks_marked_target_missing).toBe(1);
    expect(res2.skipped_markdown_count).toBe(1);

    expect(taskService.getById(t01.id).status).toBe('in_progress');
    const t02 = taskService.list({ repository_id: repo.id }).find((t) => t.task_index === 'T-02')!;
    expect(t02.is_source_removed).toBe(true);
    expect(taskService.getById(codingTask.id).is_target_missing).toBe(true);

    // Third scan: already-flagged is_source_removed row must NOT be double-counted
    const res3 = await scannerService.scanRepository(repo.id);
    expect(res3.tasks_marked_source_removed).toBe(0);
  });

  it('handles missing root_path gracefully without deleting SQLite data and guards concurrent scans', async () => {
    const repo = repoService.create({ root_path: tempDir });
    await scannerService.scanRepository(repo.id);

    // Delete directory on disk
    rmSync(tempDir, { recursive: true, force: true });
    const res = await scannerService.scanRepository(repo.id);
    expect(res.status).toBe('missing_path');
    expect(repoService.getById(repo.id).is_path_missing).toBe(true);
    // Tasks remain safely preserved in SQLite
    expect(taskService.list({ repository_id: repo.id }).length).toBeGreaterThan(0);

    // Concurrent lock check
    (scannerService as unknown as { activeLocks: Set<string> }).activeLocks.add(repo.id);
    await expect(scannerService.scanRepository(repo.id)).rejects.toMatchObject({
      code: ERROR_CODES.SCAN_IN_PROGRESS,
    });
    (scannerService as unknown as { activeLocks: Set<string> }).activeLocks.delete(repo.id);
  });

  it('honors manual WorkSpace/docs/Custom overrides including repo root (.) and external absolute folders', async () => {
    const extDir = mkdtempSync(join(tmpdir(), 'rtm-scan-ext-'));
    try {
      mkdirSync(join(tempDir, 'custom-code'), { recursive: true });
      writeFileSync(join(tempDir, 'custom-code', 'feature.ts'), 'export const f = 1;\n');
      writeFileSync(join(tempDir, 'root-note.txt'), 'root note\n');
      writeFileSync(join(extDir, 'shared.md'), '# Shared External Doc\n');

      const repo = repoService.create({ root_path: tempDir, name: 'OverrideDemo' });
      repoService.replaceMappings(repo.id, {
        mappings: [
          { category: 'workspace', label: 'WorkSpace', relative_path: 'custom-code', is_auto_detected: false },
          { category: 'docs', label: 'docs', relative_path: '.', is_auto_detected: false },
          { category: 'custom', label: 'External Docs', relative_path: extDir, is_auto_detected: false },
        ],
      });

      const res = await scannerService.scanRepository(repo.id);
      expect(res.status).toBe('ok');

      // Manual override must suppress auto-detection for workspace & docs
      const mappings = repoService.listMappings(repo.id);
      expect(mappings.filter((m) => m.category === 'workspace').map((m) => m.relative_path)).toEqual(['custom-code']);
      expect(mappings.filter((m) => m.category === 'docs').map((m) => m.relative_path)).toEqual(['.']);
      expect(mappings.filter((m) => m.category === 'custom').map((m) => m.relative_path)).toEqual([extDir]);

      const wsFiles = repoService.listCachedFiles(repo.id, { category: 'workspace' });
      expect(wsFiles.some((f) => f.relative_path === 'custom-code/feature.ts')).toBe(true);

      const docsFiles = repoService.listCachedFiles(repo.id, { category: 'docs' });
      expect(docsFiles.some((f) => f.relative_path === 'root-note.txt')).toBe(true);

      const customFiles = repoService.listCachedFiles(repo.id, { category: 'custom' });
      expect(customFiles.some((f) => f.file_name === 'shared.md')).toBe(true);
    } finally {
      rmSync(extDir, { recursive: true, force: true });
    }
  });
});

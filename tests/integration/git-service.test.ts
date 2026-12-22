import { execFileSync } from 'child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type DatabaseContext } from '../../electron/main/db/connection';
import { GitService } from '../../electron/main/services/git-service';
import { MilestoneService } from '../../electron/main/services/milestone-service';
import { RepoService } from '../../electron/main/services/repo-service';
import { TaskService } from '../../electron/main/services/task-service';
import { WorkflowStageService } from '../../electron/main/services/workflow-stage-service';

function git(cwd: string, args: string[]): string {
  return execFileSync('/usr/bin/git', args, { cwd, encoding: 'utf-8' }).trim();
}

describe('GitService isolated selective commit (T-09, AC-15, AC-16)', () => {
  let ctx: DatabaseContext;
  let repoDir: string;
  let nonGitDir: string;
  let repoService: RepoService;
  let milestoneService: MilestoneService;
  let taskService: TaskService;
  let gitService: GitService;

  beforeEach(() => {
    ctx = openDatabase(':memory:');
    repoDir = mkdtempSync(join(tmpdir(), 'rtm-git-'));
    nonGitDir = mkdtempSync(join(tmpdir(), 'rtm-nongit-'));

    git(repoDir, ['init', '-b', 'main']);
    git(repoDir, ['config', 'user.name', 'Test User']);
    git(repoDir, ['config', 'user.email', 'test@example.com']);

    mkdirSync(join(repoDir, 'src'), { recursive: true });
    writeFileSync(join(repoDir, 'src', 'a.ts'), 'export const a = 1;\n');
    writeFileSync(join(repoDir, 'src', 'b.ts'), 'export const b = 1;\n');
    writeFileSync(join(repoDir, 'README.md'), '# Demo\n');
    git(repoDir, ['add', '.']);
    git(repoDir, ['commit', '-m', 'chore: initial']);

    repoService = new RepoService(ctx.db);
    const stageService = new WorkflowStageService(ctx.db);
    milestoneService = new MilestoneService(ctx.db, repoService, stageService);
    taskService = new TaskService(ctx.db, repoService, milestoneService);
    gitService = new GitService(repoService, milestoneService, taskService);
  });

  afterEach(() => {
    ctx.close();
    rmSync(repoDir, { recursive: true, force: true });
    rmSync(nonGitDir, { recursive: true, force: true });
  });

  it('returns clean non-git state when directory is not a Git repository', async () => {
    const repo = repoService.create({ root_path: nonGitDir });
    const ms = milestoneService.ensureDefaultGeneral(repo.id);
    const review = await gitService.getMilestoneGitReview(ms.id);
    expect(review.roots).toHaveLength(1);
    expect(review.roots[0].is_git_repo).toBe(false);
  });

  it('auto-matches diffs, detects untracked files, commits ONLY checked files without sweeping pre-staged files, and preserves task status unless opted-in', async () => {
    const repo = repoService.create({ root_path: repoDir, name: 'GitDemo' });
    const ms = milestoneService.create({ repository_id: repo.id, title: 'Feature X', slug: 'feature-x' });
    const tA = taskService.create({
      repository_id: repo.id,
      milestone_id: ms.id,
      title: 'Update file A',
      task_type: 'coding',
      target_path: 'src/a.ts',
    });

    // Modify a.ts, create untracked src/new.ts, modify README.md, AND pre-stage src/b.ts externally!
    writeFileSync(join(repoDir, 'src', 'a.ts'), 'export const a = 2;\n');
    writeFileSync(join(repoDir, 'src', 'new.ts'), 'export const n = 3;\n');
    writeFileSync(join(repoDir, 'src', 'b.ts'), 'export const b = 999;\n');
    git(repoDir, ['add', 'src/b.ts']);

    const review = await gitService.getMilestoneGitReview(ms.id);
    expect(review.roots[0].is_git_repo).toBe(true);
    expect(review.roots[0].task_groups).toHaveLength(1);
    expect(review.roots[0].task_groups[0].task_id).toBe(tA.id);
    expect(review.roots[0].unassigned_files.map((f) => f.relative_path)).toEqual(
      expect.arrayContaining(['src/new.ts', 'src/b.ts'])
    );

    // Commit ONLY src/a.ts and untracked src/new.ts (NOT pre-staged src/b.ts!) without marking Done
    const commitRes = await gitService.commitSelectedFiles(ms.id, {
      git_root: repoDir,
      files: ['src/a.ts', 'src/new.ts'],
      message: 'feat: commit a and new only',
    });

    expect(commitRes.commit_hash.length).toBeGreaterThan(4);
    expect(commitRes.updated_task_ids).toEqual([]);
    // Task status remains unchanged by default (D-015)
    expect(taskService.getById(tA.id).status).toBe('todo');

    // Verify commit contained ONLY src/a.ts and src/new.ts
    const committedFiles = git(repoDir, ['show', '--pretty=', '--name-only', 'HEAD']).split('\n');
    expect(committedFiles.sort()).toEqual(['src/a.ts', 'src/new.ts']);

    // Verify pre-staged src/b.ts is STILL staged and untouched!
    const stillStaged = git(repoDir, ['diff', '--cached', '--name-only']);
    expect(stillStaged).toBe('src/b.ts');

    // Now test opt-in mark_task_ids_done
    const commitRes2 = await gitService.commitSelectedFiles(ms.id, {
      git_root: repoDir,
      files: ['src/b.ts'],
      message: 'feat: commit b and mark done',
      mark_task_ids_done: [tA.id],
    });
    expect(commitRes2.updated_task_ids).toEqual([tA.id]);
    expect(taskService.getById(tA.id).status).toBe('done');
  });

  it('does not follow untracked symlinks when building diff previews', async () => {
    const repo = repoService.create({ root_path: repoDir, name: 'SymlinkDemo' });
    const ms = milestoneService.create({ repository_id: repo.id, title: 'Sec', slug: 'sec' });
    const secretFile = join(nonGitDir, 'secret.txt');
    writeFileSync(secretFile, 'SUPER_SECRET_TOKEN_VALUE');
    symlinkSync(secretFile, join(repoDir, 'src', 'leak.txt'));

    const review = await gitService.getMilestoneGitReview(ms.id);
    const symChange = review.roots[0].unassigned_files.find((f) => f.relative_path === 'src/leak.txt');
    expect(symChange).toBeDefined();
    expect(symChange?.diff).toContain(`symlink -> ${secretFile}`);
    expect(symChange?.diff).not.toContain('SUPER_SECRET_TOKEN_VALUE');
  });

  it('rejects out-of-scope git_root and prevents marking tasks from another milestone done', async () => {
    const otherGitDir = mkdtempSync(join(tmpdir(), 'rtm-other-git-'));
    try {
      git(otherGitDir, ['init', '-b', 'main']);
      git(otherGitDir, ['config', 'user.name', 'Test User']);
      git(otherGitDir, ['config', 'user.email', 'test@example.com']);
      writeFileSync(join(otherGitDir, 'x.txt'), 'hello\n');
      git(otherGitDir, ['add', '.']);
      git(otherGitDir, ['commit', '-m', 'init']);
      writeFileSync(join(otherGitDir, 'x.txt'), 'world\n');

      const repo = repoService.create({ root_path: repoDir, name: 'ScopeDemo' });
      const ms1 = milestoneService.create({ repository_id: repo.id, title: 'MS1', slug: 'ms1' });
      const ms2 = milestoneService.create({ repository_id: repo.id, title: 'MS2', slug: 'ms2' });
      const otherTask = taskService.create({
        repository_id: repo.id,
        milestone_id: ms2.id,
        title: 'Task in MS2',
        task_type: 'coding',
        target_path: 'src/a.ts',
      });

      await expect(
        gitService.commitSelectedFiles(ms1.id, {
          git_root: otherGitDir,
          files: ['x.txt'],
          message: 'chore: out of scope root',
        })
      ).rejects.toMatchObject({ statusCode: 400 });

      writeFileSync(join(repoDir, 'src', 'a.ts'), 'export const a = 42;\n');
      const res = await gitService.commitSelectedFiles(ms1.id, {
        git_root: repoDir,
        files: ['src/a.ts'],
        message: 'feat: commit within ms1',
        mark_task_ids_done: [otherTask.id],
      });
      expect(res.updated_task_ids).toEqual([]);
      expect(taskService.getById(otherTask.id).status).toBe('todo');
    } finally {
      rmSync(otherGitDir, { recursive: true, force: true });
    }
  });
});

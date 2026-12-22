import { execFile } from 'child_process';
import { existsSync, promises as fs, statSync } from 'fs';
import { tmpdir } from 'os';
import { basename, dirname, join, normalize } from 'path';
import { promisify } from 'util';
import { nanoid } from 'nanoid';
import {
  DomainError,
  ERROR_CODES,
  GitCommitRequestSchema,
  type GitCommitResponse,
  type GitFileChange,
  type GitReviewResponse,
  type GitRootReview,
} from '@shared/contracts';
import { matchFilesToTasks } from '../utils/git-diff-matcher';
import { resolveCodingTargetPath } from '../utils/path-utils';
import type { MilestoneService } from './milestone-service';
import type { RepoService } from './repo-service';
import type { TaskService } from './task-service';

const execFileAsync = promisify(execFile);
const GIT_BIN = '/usr/bin/git';
const MAX_UNTRACKED_PREVIEW_BYTES = 512 * 1024;

interface ExecGitResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

async function runGit(
  cwd: string,
  args: string[],
  envOverrides?: Record<string, string>
): Promise<ExecGitResult> {
  try {
    const { stdout, stderr } = await execFileAsync(GIT_BIN, args, {
      cwd,
      maxBuffer: 16 * 1024 * 1024,
      env: envOverrides ? { ...process.env, ...envOverrides } : process.env,
    });
    return { stdout, stderr, exitCode: 0 };
  } catch (err: unknown) {
    const e = err as { stdout?: string; stderr?: string; code?: number };
    return {
      stdout: e.stdout ?? '',
      stderr: e.stderr ?? (err instanceof Error ? err.message : String(err)),
      exitCode: typeof e.code === 'number' ? e.code : 1,
    };
  }
}

function countDiffLines(diff: string): { additions: number; deletions: number } {
  let additions = 0;
  let deletions = 0;
  for (const line of diff.split('\n')) {
    if (line.startsWith('+++') || line.startsWith('---')) continue;
    if (line.startsWith('+')) additions++;
    else if (line.startsWith('-')) deletions++;
  }
  return { additions, deletions };
}

export class GitService {
  constructor(
    private readonly repoService: RepoService,
    private readonly milestoneService: MilestoneService,
    private readonly taskService: TaskService
  ) {}

  private async discoverMilestoneGitRoots(milestoneId: string): Promise<{
    repo: ReturnType<RepoService['getById']>;
    tasks: ReturnType<TaskService['list']>;
    rootsMap: Map<string, { label: string; isExternal: boolean; isGitRepo: boolean }>;
  }> {
    const milestone = this.milestoneService.getById(milestoneId);
    const repo = this.repoService.getById(milestone.repository_id);
    const tasks = this.taskService.list({ milestone_id: milestoneId });

    // Discover main Git root + any distinct external Git roots for Coding tasks (D-007, FR-15)
    const rootsMap = new Map<string, { label: string; isExternal: boolean; isGitRepo: boolean }>();

    const mainTop = await this.findGitTopLevel(repo.root_path);
    if (mainTop) {
      rootsMap.set(mainTop, { label: repo.name, isExternal: false, isGitRepo: true });
    } else {
      rootsMap.set(repo.root_path, { label: repo.name, isExternal: false, isGitRepo: false });
    }

    for (const t of tasks) {
      if (t.task_type !== 'coding' || !t.target_path) continue;
      const absTarget = resolveCodingTargetPath(repo.root_path, t.target_path);
      const probeDir = existsSync(absTarget)
        ? statSync(absTarget).isDirectory()
          ? absTarget
          : dirname(absTarget)
        : existsSync(dirname(absTarget))
          ? dirname(absTarget)
          : null;
      if (!probeDir) continue;
      const extTop = await this.findGitTopLevel(probeDir);
      if (extTop && !rootsMap.has(extTop)) {
        rootsMap.set(extTop, {
          label: `${basename(extTop)} (external)`,
          isExternal: true,
          isGitRepo: true,
        });
      }
    }

    return { repo, tasks, rootsMap };
  }

  async getMilestoneGitReview(milestoneId: string): Promise<GitReviewResponse> {
    const { repo, tasks, rootsMap } = await this.discoverMilestoneGitRoots(milestoneId);

    const roots: GitRootReview[] = [];
    for (const [gitRoot, meta] of rootsMap.entries()) {
      if (!meta.isGitRepo) {
        roots.push({
          git_root: gitRoot,
          label: meta.label,
          branch: null,
          is_external: meta.isExternal,
          is_git_repo: false,
          task_groups: [],
          unassigned_files: [],
          total_changed_files: 0,
        });
        continue;
      }

      const branchRes = await runGit(gitRoot, ['rev-parse', '--abbrev-ref', 'HEAD']);
      const branch = branchRes.exitCode === 0 ? branchRes.stdout.trim() : null;

      const changes = await this.collectChanges(gitRoot);
      const { taskGroups, unassignedFiles } = matchFilesToTasks(repo.root_path, tasks, changes);

      roots.push({
        git_root: gitRoot,
        label: meta.label,
        branch,
        is_external: meta.isExternal,
        is_git_repo: true,
        task_groups: taskGroups,
        unassigned_files: unassignedFiles,
        total_changed_files: changes.length,
      });
    }

    return {
      milestone_id: milestoneId,
      roots,
    };
  }

  /**
   * Isolated Selective Git Commit (BR-14, BR-15):
   * Commits STRICTLY the checked files without sweeping unrelated pre-staged files.
   */
  async commitSelectedFiles(milestoneId: string, input: unknown): Promise<GitCommitResponse> {
    const parsed = GitCommitRequestSchema.safeParse(input);
    if (!parsed.success) {
      throw new DomainError(ERROR_CODES.VALIDATION_ERROR, 'Invalid git commit input', 400, parsed.error.flatten());
    }

    const { rootsMap } = await this.discoverMilestoneGitRoots(milestoneId);
    const { git_root: gitRoot, files, message, mark_task_ids_done: markDoneIds } = parsed.data;

    const top = await this.findGitTopLevel(gitRoot);
    if (!top) {
      throw new DomainError(ERROR_CODES.NOT_A_GIT_REPO, `Not a Git repository: ${gitRoot}`, 400);
    }

    const allowedRoot = rootsMap.get(top);
    if (!allowedRoot || !allowedRoot.isGitRepo) {
      throw new DomainError(
        ERROR_CODES.VALIDATION_ERROR,
        'Selected git_root is outside this milestone scope',
        400
      );
    }

    const hasHead = (await runGit(top, ['rev-parse', '--verify', 'HEAD'])).exitCode === 0;
    const { statusMap, renamedFromMap } = await this.getPorcelainStatusMap(top);
    const untrackedSelected = files.filter((f) => statusMap.get(f) === '??');

    // Expand staged renames/copies so both old and new paths are committed together
    const commitPathspecs = Array.from(
      new Set(
        files.flatMap((f) => {
          const prev = renamedFromMap.get(f);
          return prev ? [prev, f] : [f];
        })
      )
    );

    if (hasHead) {
      // 1. Mark selected untracked files as intent-to-add (-N) so `git commit --only` can include them
      // without staging their contents into the real index!
      if (untrackedSelected.length > 0) {
        const intentRes = await runGit(top, ['add', '-N', '--', ...untrackedSelected]);
        if (intentRes.exitCode !== 0) {
          throw new DomainError(ERROR_CODES.GIT_COMMIT_FAILED, intentRes.stderr || 'git add -N failed', 422);
        }
      }

      // 2. `git commit --only -m <msg> -- <files>` commits ONLY <files> in an isolated temp index
      // while preserving any unrelated pre-staged files in the main index!
      const commitRes = await runGit(top, ['commit', '--only', '-m', message, '--', ...commitPathspecs]);
      if (commitRes.exitCode !== 0) {
        if (untrackedSelected.length > 0) {
          await runGit(top, ['reset', '--', ...untrackedSelected]);
        }
        throw new DomainError(
          ERROR_CODES.GIT_COMMIT_FAILED,
          commitRes.stderr.trim() || commitRes.stdout.trim() || 'Git commit failed',
          422
        );
      }
    } else {
      // Unborn HEAD (initial commit in brand-new repo): use a temporary GIT_INDEX_FILE
      const tempIndex = join(tmpdir(), `rtm-git-idx-${nanoid()}`);
      try {
        const addRes = await runGit(top, ['add', '--', ...commitPathspecs], { GIT_INDEX_FILE: tempIndex });
        if (addRes.exitCode !== 0) {
          throw new DomainError(ERROR_CODES.GIT_COMMIT_FAILED, addRes.stderr || 'git add failed', 422);
        }
        const commitRes = await runGit(top, ['commit', '-m', message], { GIT_INDEX_FILE: tempIndex });
        if (commitRes.exitCode !== 0) {
          throw new DomainError(
            ERROR_CODES.GIT_COMMIT_FAILED,
            commitRes.stderr.trim() || commitRes.stdout.trim() || 'Git commit failed',
            422
          );
        }
        // Sync committed files into real index so they don't appear deleted/untracked, preserving other pre-staged files
        await runGit(top, ['add', '--', ...commitPathspecs]);
      } finally {
        await fs.rm(tempIndex, { force: true });
      }
    }

    const shaRes = await runGit(top, ['rev-parse', '--short', 'HEAD']);
    const commitHash = shaRes.exitCode === 0 ? shaRes.stdout.trim() : '';

    // Respect D-015: only mark tasks Done if explicitly opted-in by user, scoped strictly to this milestone
    const updatedTaskIds =
      markDoneIds.length > 0 ? this.taskService.markManyDone(markDoneIds, milestoneId) : [];

    return {
      commit_hash: commitHash,
      git_root: top,
      committed_files: files,
      updated_task_ids: updatedTaskIds,
    };
  }

  private async findGitTopLevel(dir: string): Promise<string | null> {
    if (!existsSync(dir)) return null;
    const res = await runGit(dir, ['rev-parse', '--show-toplevel']);
    if (res.exitCode !== 0) return null;
    const out = res.stdout.trim();
    return out ? normalize(out) : null;
  }

  private async getPorcelainStatusMap(gitRoot: string): Promise<{
    statusMap: Map<string, string>;
    renamedFromMap: Map<string, string>;
  }> {
    const res = await runGit(gitRoot, ['status', '--porcelain=v1', '-z', '-uall']);
    const statusMap = new Map<string, string>();
    const renamedFromMap = new Map<string, string>();
    if (res.exitCode !== 0 || !res.stdout) return { statusMap, renamedFromMap };

    const entries = res.stdout.split('\0').filter((e) => e.length > 0);
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      const xy = entry.slice(0, 2);
      const relPath = entry.slice(3);
      statusMap.set(relPath, xy);
      if (xy.startsWith('R') || xy.startsWith('C')) {
        if (i + 1 < entries.length) {
          renamedFromMap.set(relPath, entries[i + 1]);
        }
        // Skip original path token following rename in -z output
        i++;
      }
    }
    return { statusMap, renamedFromMap };
  }

  private async collectChanges(gitRoot: string): Promise<GitFileChange[]> {
    const { statusMap } = await this.getPorcelainStatusMap(gitRoot);
    const hasHead = (await runGit(gitRoot, ['rev-parse', '--verify', 'HEAD'])).exitCode === 0;
    const changes: GitFileChange[] = [];

    for (const [relPath, xy] of statusMap.entries()) {
      const absPath = normalize(join(gitRoot, relPath));
      let changeType: GitFileChange['change_type'] = 'modified';
      if (xy === '??') changeType = 'untracked';
      else if (xy.includes('D')) changeType = 'deleted';
      else if (xy.includes('R')) changeType = 'renamed';
      else if (xy.includes('A')) changeType = 'added';

      let diff = '';
      let isBinary = false;

      if (changeType === 'untracked') {
        const preview = await this.buildUntrackedDiff(absPath, relPath);
        diff = preview.diff;
        isBinary = preview.isBinary;
      } else {
        const diffArgs = hasHead
          ? ['diff', 'HEAD', '--', relPath]
          : ['diff', '--cached', '--', relPath];
        const diffRes = await runGit(gitRoot, diffArgs);
        diff = diffRes.stdout;
        if (!diff && !hasHead) {
          const wtRes = await runGit(gitRoot, ['diff', '--', relPath]);
          diff = wtRes.stdout;
        }
        isBinary = diff.includes('Binary files ') && diff.includes(' differ');
      }

      const { additions, deletions } = isBinary ? { additions: 0, deletions: 0 } : countDiffLines(diff);

      changes.push({
        relative_path: relPath,
        absolute_path: absPath,
        status_code: xy.trim() || 'M',
        change_type: changeType,
        additions,
        deletions,
        diff,
        is_binary: isBinary,
        affected_task_indices: [],
      });
    }

    return changes;
  }

  private async buildUntrackedDiff(
    absPath: string,
    relPath: string
  ): Promise<{ diff: string; isBinary: boolean }> {
    try {
      const st = await fs.lstat(absPath);
      if (st.isSymbolicLink()) {
        const target = await fs.readlink(absPath);
        return {
          diff: `--- /dev/null\n+++ b/${relPath}\n@@ -0,0 +1 @@\n+ (symlink -> ${target})`,
          isBinary: false,
        };
      }
      if (st.size > MAX_UNTRACKED_PREVIEW_BYTES) {
        return {
          diff: `--- /dev/null\n+++ b/${relPath}\n@@ -0,0 +1 @@\n+ (File larger than 512 KB preview limit)`,
          isBinary: true,
        };
      }
      const buf = await fs.readFile(absPath);
      if (buf.includes(0)) {
        return { diff: `Binary file ${relPath} (untracked)`, isBinary: true };
      }
      const lines = buf.toString('utf-8').split(/\r?\n/);
      const body = lines.map((l) => `+${l}`).join('\n');
      return {
        diff: `--- /dev/null\n+++ b/${relPath}\n@@ -0,0 +1,${lines.length} @@\n${body}`,
        isBinary: false,
      };
    } catch {
      return { diff: '', isBinary: false };
    }
  }
}

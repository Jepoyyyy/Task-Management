import { normalize, sep } from 'path';
import type { GitFileChange, GitTaskDiffGroup, Task } from '@shared/contracts';
import { resolveCodingTargetPath } from './path-utils';

export interface DiffMatchResult {
  taskGroups: GitTaskDiffGroup[];
  unassignedFiles: GitFileChange[];
}

function matchesTargetPath(fileAbs: string, targetAbs: string): boolean {
  const normFile = normalize(fileAbs);
  const normTarget = normalize(targetAbs).replace(/[\\/]+$/, '');
  if (normFile === normTarget) return true;
  return normFile.startsWith(normTarget + sep);
}

/**
 * Matches Git changed/untracked files to Milestone Coding Tasks using most-specific
 * (exact file / longest folder prefix) target_path tie-breaker (BR-14, D-028).
 * Records ALL matching task indices on each file so affected indices stay transparent.
 */
export function matchFilesToTasks(
  repoRootPath: string,
  milestoneTasks: Task[],
  changes: GitFileChange[]
): DiffMatchResult {
  const candidates = milestoneTasks
    .filter((t) => t.task_type === 'coding' && t.target_path && t.target_path.trim().length > 0)
    .map((t) => ({
      task: t,
      resolvedTarget: resolveCodingTargetPath(repoRootPath, t.target_path!),
    }));

  const groupMap = new Map<string, GitTaskDiffGroup>();
  const unassignedFiles: GitFileChange[] = [];

  for (const file of changes) {
    const matched = candidates.filter((c) => matchesTargetPath(file.absolute_path, c.resolvedTarget));

    if (matched.length === 0) {
      unassignedFiles.push({ ...file, affected_task_indices: [] });
      continue;
    }

    // Sort longest resolved target path first so exact file > nested folder > shallow folder
    matched.sort((a, b) => b.resolvedTarget.length - a.resolvedTarget.length);

    const affectedIndices = matched.map((m) => m.task.task_index || m.task.id.slice(0, 6));
    const winner = matched[0].task;
    const enrichedFile: GitFileChange = {
      ...file,
      affected_task_indices: affectedIndices,
    };

    let group = groupMap.get(winner.id);
    if (!group) {
      group = {
        task_id: winner.id,
        task_index: winner.task_index,
        task_title: winner.title,
        target_path: winner.target_path,
        files: [],
        total_additions: 0,
        total_deletions: 0,
      };
      groupMap.set(winner.id, group);
    }

    group.files.push(enrichedFile);
    group.total_additions += file.additions;
    group.total_deletions += file.deletions;
  }

  const taskGroups = Array.from(groupMap.values()).sort((a, b) =>
    (a.task_index ?? a.task_title).localeCompare(b.task_index ?? b.task_title)
  );

  return { taskGroups, unassignedFiles };
}

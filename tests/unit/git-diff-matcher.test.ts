import { describe, expect, it } from 'vitest';
import type { GitFileChange, Task } from '@shared/contracts';
import { matchFilesToTasks } from '../../electron/main/utils/git-diff-matcher';

function makeTask(partial: Partial<Task> & { id: string; title: string }): Task {
  const now = new Date().toISOString();
  return {
    repository_id: 'repo1',
    milestone_id: 'ms1',
    task_index: 'T-01',
    description: '',
    status: 'todo',
    task_type: 'coding',
    target_path: null,
    folder_category: 'code_repo',
    linked_files: [],
    priority: null,
    due_date: null,
    source_kind: 'manual',
    source_file: null,
    normalized_title: null,
    is_source_removed: false,
    is_target_missing: false,
    sort_order: 0,
    created_at: now,
    updated_at: now,
    ...partial,
  };
}

describe('git-diff-matcher (BR-14)', () => {
  it('assigns files to the most-specific target_path and records all affected task indices + Unassigned Changes', () => {
    const tasks: Task[] = [
      makeTask({ id: 't1', task_index: 'T-01', title: 'Auth module', target_path: 'src/auth' }),
      makeTask({ id: 't2', task_index: 'T-02', title: 'Login handler', target_path: 'src/auth/login.ts' }),
    ];

    const changes: GitFileChange[] = [
      {
        relative_path: 'src/auth/login.ts',
        absolute_path: '/repo/src/auth/login.ts',
        status_code: 'M',
        change_type: 'modified',
        additions: 10,
        deletions: 2,
        diff: '+ok',
        is_binary: false,
        affected_task_indices: [],
      },
      {
        relative_path: 'src/auth/logout.ts',
        absolute_path: '/repo/src/auth/logout.ts',
        status_code: 'M',
        change_type: 'modified',
        additions: 4,
        deletions: 0,
        diff: '+out',
        is_binary: false,
        affected_task_indices: [],
      },
      {
        relative_path: 'README.md',
        absolute_path: '/repo/README.md',
        status_code: 'M',
        change_type: 'modified',
        additions: 1,
        deletions: 0,
        diff: '+doc',
        is_binary: false,
        affected_task_indices: [],
      },
    ];

    const res = matchFilesToTasks('/repo', tasks, changes);
    expect(res.taskGroups).toHaveLength(2);

    const t2Group = res.taskGroups.find((g) => g.task_id === 't2')!;
    expect(t2Group.files).toHaveLength(1);
    expect(t2Group.files[0].relative_path).toBe('src/auth/login.ts');
    // Both T-02 (most specific) and T-01 (parent folder) recorded in affected_task_indices
    expect(t2Group.files[0].affected_task_indices).toEqual(['T-02', 'T-01']);

    const t1Group = res.taskGroups.find((g) => g.task_id === 't1')!;
    expect(t1Group.files).toHaveLength(1);
    expect(t1Group.files[0].relative_path).toBe('src/auth/logout.ts');

    expect(res.unassignedFiles).toHaveLength(1);
    expect(res.unassignedFiles[0].relative_path).toBe('README.md');
  });
});

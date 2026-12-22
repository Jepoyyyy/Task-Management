import { z } from 'zod';

export const GitCommitRequestSchema = z.object({
  git_root: z.string().trim().min(1),
  files: z.array(z.string().trim().min(1)).min(1, 'Select at least one file to commit'),
  message: z.string().trim().min(1, 'Commit message is required').max(1000),
  mark_task_ids_done: z.array(z.string().trim().min(1)).optional().default([]),
});

export interface GitFileChange {
  relative_path: string;
  absolute_path: string;
  status_code: string;
  change_type: 'modified' | 'added' | 'deleted' | 'renamed' | 'untracked';
  additions: number;
  deletions: number;
  diff: string;
  is_binary: boolean;
  affected_task_indices: string[];
}

export interface GitTaskDiffGroup {
  task_id: string;
  task_index: string | null;
  task_title: string;
  target_path: string | null;
  files: GitFileChange[];
  total_additions: number;
  total_deletions: number;
}

export interface GitRootReview {
  git_root: string;
  label: string;
  branch: string | null;
  is_external: boolean;
  is_git_repo: boolean;
  task_groups: GitTaskDiffGroup[];
  unassigned_files: GitFileChange[];
  total_changed_files: number;
}

export interface GitReviewResponse {
  milestone_id: string;
  roots: GitRootReview[];
}

export interface GitCommitResponse {
  commit_hash: string;
  git_root: string;
  committed_files: string[];
  updated_task_ids: string[];
}

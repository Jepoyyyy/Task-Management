import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { GitCommitResponse, GitReviewResponse } from '@shared/contracts';
import { apiRequest } from '@/lib/api-client';

export function useGitReview(milestoneId: string) {
  return useQuery({
    queryKey: ['git-review', milestoneId],
    queryFn: () => apiRequest<GitReviewResponse>(`/api/milestones/${milestoneId}/git-review`),
    enabled: Boolean(milestoneId),
  });
}

export function useGitCommit(milestoneId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      git_root: string;
      files: string[];
      message: string;
      mark_task_ids_done?: string[];
    }) =>
      apiRequest<GitCommitResponse>(`/api/milestones/${milestoneId}/git-commit`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['git-review', milestoneId] });
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: ['milestones'] });
      void qc.invalidateQueries({ queryKey: ['repositories'] });
    },
  });
}

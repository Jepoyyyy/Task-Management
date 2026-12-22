import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { MilestoneStageStatus, MilestoneType, MilestoneWithProgress } from '@shared/contracts';
import { apiRequest } from '@/lib/api-client';

export function useMilestones(repositoryId?: string) {
  return useQuery({
    queryKey: ['milestones', repositoryId ?? 'all'],
    queryFn: () => {
      const qs = repositoryId ? `?repository_id=${encodeURIComponent(repositoryId)}` : '';
      return apiRequest<MilestoneWithProgress[]>(`/api/milestones${qs}`);
    },
  });
}

export function useMilestone(milestoneId: string) {
  return useQuery({
    queryKey: ['milestones', 'detail', milestoneId],
    queryFn: () => apiRequest<MilestoneWithProgress>(`/api/milestones/${milestoneId}`),
    enabled: Boolean(milestoneId),
  });
}

export function useMilestoneStages(milestoneId: string, enabled = true) {
  return useQuery({
    queryKey: ['milestone-stages', milestoneId],
    queryFn: () => apiRequest<MilestoneStageStatus[]>(`/api/milestones/${milestoneId}/stages`),
    enabled: Boolean(milestoneId) && enabled,
  });
}

export function useCreateMilestone() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      repository_id: string;
      title: string;
      slug?: string;
      milestone_type: MilestoneType;
      description?: string;
    }) =>
      apiRequest<MilestoneWithProgress>('/api/milestones', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: (ms) => {
      void qc.invalidateQueries({ queryKey: ['milestones'] });
      void qc.invalidateQueries({ queryKey: ['repositories'] });
      void qc.invalidateQueries({ queryKey: ['milestones', ms.repository_id] });
    },
  });
}

export function useDeleteMilestone() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ deleted: boolean }>(`/api/milestones/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['milestones'] });
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: ['repositories'] });
    },
  });
}

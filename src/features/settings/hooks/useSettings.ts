import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { AppSettings, MilestoneWorkflowConfig, WorkflowStage } from '@shared/contracts';
import { apiRequest } from '@/lib/api-client';

export function useSettings() {
  return useQuery({
    queryKey: ['settings'],
    queryFn: () => apiRequest<AppSettings>('/api/settings'),
  });
}

export function useUpdateSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { cli_binary_path?: string; api_port?: number }) =>
      apiRequest<AppSettings>('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['settings'] });
    },
  });
}

export function useWorkflowStages() {
  return useQuery({
    queryKey: ['workflow-stages'],
    queryFn: () => apiRequest<WorkflowStage[]>('/api/workflow-stages'),
  });
}

export function useMilestoneWorkflowConfig(milestoneId: string, enabled = true) {
  return useQuery({
    queryKey: ['milestone-workflow-config', milestoneId],
    queryFn: () =>
      apiRequest<MilestoneWorkflowConfig>(`/api/milestones/${milestoneId}/workflow-stages`),
    enabled: Boolean(milestoneId) && enabled,
  });
}

export function useEnableMilestoneWorkflowOverride(milestoneId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiRequest<MilestoneWorkflowConfig>(
        `/api/milestones/${milestoneId}/workflow-stages/override`,
        { method: 'POST' }
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['milestone-workflow-config', milestoneId] });
      void qc.invalidateQueries({ queryKey: ['milestone-stages', milestoneId] });
    },
  });
}

export function useResetMilestoneWorkflowOverride(milestoneId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      apiRequest<MilestoneWorkflowConfig>(
        `/api/milestones/${milestoneId}/workflow-stages/override`,
        { method: 'DELETE' }
      ),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['milestone-workflow-config', milestoneId] });
      void qc.invalidateQueries({ queryKey: ['milestone-stages', milestoneId] });
    },
  });
}

export function useCreateWorkflowStage(milestoneId?: string) {
  const qc = useQueryClient();
  const basePath = milestoneId
    ? `/api/milestones/${milestoneId}/workflow-stages`
    : '/api/workflow-stages';
  return useMutation({
    mutationFn: (payload: {
      stage_key: string;
      name: string;
      skill_command: string;
      artifact_filename: string;
      is_enabled?: boolean;
    }) =>
      apiRequest<WorkflowStage>(basePath, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['workflow-stages'] });
      void qc.invalidateQueries({ queryKey: ['milestone-stages'] });
      void qc.invalidateQueries({ queryKey: ['milestone-workflow-config'] });
    },
  });
}

export function useUpdateWorkflowStage(milestoneId?: string) {
  const qc = useQueryClient();
  const basePath = milestoneId
    ? `/api/milestones/${milestoneId}/workflow-stages`
    : '/api/workflow-stages';
  return useMutation({
    mutationFn: ({
      id,
      ...payload
    }: {
      id: string;
      stage_key?: string;
      name?: string;
      skill_command?: string;
      artifact_filename?: string;
      is_enabled?: boolean;
    }) =>
      apiRequest<WorkflowStage>(`${basePath}/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['workflow-stages'] });
      void qc.invalidateQueries({ queryKey: ['milestone-stages'] });
      void qc.invalidateQueries({ queryKey: ['milestone-workflow-config'] });
    },
  });
}

export function useReorderWorkflowStages(milestoneId?: string) {
  const qc = useQueryClient();
  const basePath = milestoneId
    ? `/api/milestones/${milestoneId}/workflow-stages/reorder`
    : '/api/workflow-stages/reorder';
  return useMutation({
    mutationFn: (orderedIds: string[]) =>
      apiRequest<WorkflowStage[]>(basePath, {
        method: 'PUT',
        body: JSON.stringify({ ordered_ids: orderedIds }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['workflow-stages'] });
      void qc.invalidateQueries({ queryKey: ['milestone-stages'] });
      void qc.invalidateQueries({ queryKey: ['milestone-workflow-config'] });
    },
  });
}

export function useDeleteWorkflowStage(milestoneId?: string) {
  const qc = useQueryClient();
  const basePath = milestoneId
    ? `/api/milestones/${milestoneId}/workflow-stages`
    : '/api/workflow-stages';
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ deleted: boolean }>(`${basePath}/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['workflow-stages'] });
      void qc.invalidateQueries({ queryKey: ['milestone-stages'] });
      void qc.invalidateQueries({ queryKey: ['milestone-workflow-config'] });
    },
  });
}

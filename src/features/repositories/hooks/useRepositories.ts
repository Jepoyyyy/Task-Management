import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Repository, RepositorySummary, ScanResult } from '@shared/contracts';
import { apiRequest } from '@/lib/api-client';

export function useRepositories() {
  return useQuery({
    queryKey: ['repositories'],
    queryFn: () => apiRequest<RepositorySummary[]>('/api/repositories'),
  });
}

export function useCreateRepository() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: { name?: string; root_path: string }) =>
      apiRequest<Repository>('/api/repositories', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['repositories'] });
    },
  });
}

export function useUpdateRepository() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...payload }: { id: string; name?: string; root_path?: string }) =>
      apiRequest<Repository>(`/api/repositories/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['repositories'] });
    },
  });
}

export function useDeleteRepository() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ deleted: boolean }>(`/api/repositories/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['repositories'] });
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: ['milestones'] });
    },
  });
}

export function useScanRepository() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<ScanResult>(`/api/repositories/${id}/scan`, { method: 'POST' }),
    onSuccess: (_res, repoId) => {
      void qc.invalidateQueries({ queryKey: ['repositories'] });
      void qc.invalidateQueries({ queryKey: ['milestones', repoId] });
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: ['repo-mappings', repoId] });
      void qc.invalidateQueries({ queryKey: ['repo-files', repoId] });
      void qc.invalidateQueries({ queryKey: ['milestone-stages'] });
    },
  });
}

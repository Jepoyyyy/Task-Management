import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { CachedFile, FolderCategory, FolderMapping } from '@shared/contracts';
import { apiRequest } from '@/lib/api-client';

export function useFolderMappings(repositoryId: string) {
  return useQuery({
    queryKey: ['repo-mappings', repositoryId],
    queryFn: () => apiRequest<FolderMapping[]>(`/api/repositories/${repositoryId}/mappings`),
    enabled: Boolean(repositoryId),
  });
}

export function useUpdateFolderMappings(repositoryId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (
      mappings: Array<{
        category: FolderCategory;
        label: string;
        relative_path: string;
        is_auto_detected?: boolean;
      }>
    ) =>
      apiRequest<FolderMapping[]>(`/api/repositories/${repositoryId}/mappings`, {
        method: 'PUT',
        body: JSON.stringify({ mappings }),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['repo-mappings', repositoryId] });
      void qc.invalidateQueries({ queryKey: ['repo-files', repositoryId] });
    },
  });
}

export function useCachedFiles(repositoryId: string, category: string, search: string) {
  return useQuery({
    queryKey: ['repo-files', repositoryId, category, search],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (category && category !== 'all') qs.set('category', category);
      if (search.trim()) qs.set('search', search.trim());
      return apiRequest<CachedFile[]>(`/api/repositories/${repositoryId}/files?${qs.toString()}`);
    },
    enabled: Boolean(repositoryId),
  });
}

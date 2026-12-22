import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  FolderCategory,
  Task,
  TaskPriority,
  TaskStatus,
  TaskType,
  TaskWithRepoBadge,
} from '@shared/contracts';
import { apiRequest } from '@/lib/api-client';

export interface TaskQueryFilters {
  repository_id?: string;
  milestone_id?: string;
  status?: TaskStatus;
  task_type?: TaskType;
  priority?: TaskPriority;
  search?: string;
}

export function useTasks(filters: TaskQueryFilters = {}) {
  return useQuery({
    queryKey: ['tasks', filters],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (filters.repository_id) qs.set('repository_id', filters.repository_id);
      if (filters.milestone_id) qs.set('milestone_id', filters.milestone_id);
      if (filters.status) qs.set('status', filters.status);
      if (filters.task_type) qs.set('task_type', filters.task_type);
      if (filters.priority) qs.set('priority', filters.priority);
      if (filters.search?.trim()) qs.set('search', filters.search.trim());
      const query = qs.toString();
      return apiRequest<TaskWithRepoBadge[]>(`/api/tasks${query ? `?${query}` : ''}`);
    },
  });
}

export function useCreateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: {
      repository_id: string;
      milestone_id?: string;
      title: string;
      description?: string;
      task_type: TaskType;
      target_path?: string | null;
      folder_category?: FolderCategory | null;
      linked_files?: string[];
      priority?: TaskPriority | null;
      due_date?: string | null;
    }) =>
      apiRequest<Task>('/api/tasks', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: ['milestones'] });
      void qc.invalidateQueries({ queryKey: ['repositories'] });
    },
  });
}

export function useUpdateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      ...payload
    }: {
      id: string;
      title?: string;
      description?: string;
      status?: TaskStatus;
      task_type?: TaskType;
      target_path?: string | null;
      folder_category?: FolderCategory | null;
      priority?: TaskPriority | null;
      due_date?: string | null;
      milestone_id?: string;
    }) =>
      apiRequest<Task>(`/api/tasks/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: ['milestones'] });
      void qc.invalidateQueries({ queryKey: ['repositories'] });
    },
  });
}

export function useDeleteTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      apiRequest<{ deleted: boolean }>(`/api/tasks/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['tasks'] });
      void qc.invalidateQueries({ queryKey: ['milestones'] });
      void qc.invalidateQueries({ queryKey: ['repositories'] });
    },
  });
}

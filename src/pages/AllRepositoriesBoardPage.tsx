import { useState } from 'react';
import type {
  MilestoneWithProgress,
  RepositorySummary,
  Task,
  TaskPriority,
  TaskStatus,
  TaskType,
  TaskWithRepoBadge,
} from '@shared/contracts';
import { Button, Select } from '@/components/ui';
import { ConfirmDialog, PageHeader, SearchFilterBar } from '@/components/shared';
import { useDebounce } from '@/hooks/useDebounce';
import { KanbanBoard } from '@/features/board/components/KanbanBoard';
import { TaskFormModal } from '@/features/board/components/TaskFormModal';
import { useDeleteTask, useTasks, useUpdateTask } from '@/features/board/hooks/useTasks';

export interface AllRepositoriesBoardPageProps {
  repositories: RepositorySummary[];
  milestones: MilestoneWithProgress[];
}

/**
 * Unified SQLite-only Board across all registered repositories (< 100 ms, no disk scan).
 * @example
 * <AllRepositoriesBoardPage repositories={repos} milestones={milestones} />
 */
export function AllRepositoriesBoardPage({
  repositories,
  milestones,
}: AllRepositoriesBoardPageProps) {
  const [search, setSearch] = useState('');
  const [repoFilter, setRepoFilter] = useState('');
  const [milestoneFilter, setMilestoneFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [priorityFilter, setPriorityFilter] = useState('');
  const [isTaskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [deletingTask, setDeletingTask] = useState<TaskWithRepoBadge | null>(null);

  const visibleMilestones = repoFilter
    ? milestones.filter((m) => m.repository_id === repoFilter)
    : milestones;

  const debouncedSearch = useDebounce(search, 180);
  const { data: tasks = [], isLoading, error, refetch } = useTasks({
    repository_id: repoFilter || undefined,
    milestone_id: milestoneFilter || undefined,
    task_type: (typeFilter || undefined) as TaskType | undefined,
    priority: (priorityFilter || undefined) as TaskPriority | undefined,
    search: debouncedSearch || undefined,
  });

  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();

  const handleStatusChange = (task: TaskWithRepoBadge, status: TaskStatus) => {
    updateTask.mutate({ id: task.id, status });
  };

  const resetFilters = () => {
    setSearch('');
    setRepoFilter('');
    setMilestoneFilter('');
    setTypeFilter('');
    setPriorityFilter('');
  };

  const hasFilters = Boolean(repoFilter || milestoneFilter || typeFilter || priorityFilter);

  return (
    <div className="flex flex-col gap-5 p-8">
      <PageHeader
        title="All Repositories Board"
        subtitle={`Unified view of tasks across all ${repositories.length} registered repositories`}
        actions={
          <Button
            disabled={repositories.length === 0}
            onClick={() => {
              setEditingTask(null);
              setTaskModalOpen(true);
            }}
          >
            + Add Task
          </Button>
        }
      />

      <SearchFilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search across all repositories..."
        showReset={hasFilters}
        onReset={resetFilters}
        actions={
          <span className="text-xs font-medium text-muted-foreground">
            Showing {tasks.length} tasks
          </span>
        }
      >
        <Select
          value={repoFilter}
          onChange={(e) => {
            setRepoFilter(e.target.value);
            setMilestoneFilter('');
          }}
          options={[
            { value: '', label: `Repo: All (${repositories.length})` },
            ...repositories.map((r) => ({ value: r.id, label: r.name })),
          ]}
        />
        <Select
          value={milestoneFilter}
          onChange={(e) => setMilestoneFilter(e.target.value)}
          options={[
            { value: '', label: `Milestone: All (${visibleMilestones.length})` },
            ...visibleMilestones.map((m) => ({ value: m.id, label: m.title })),
          ]}
        />
        <Select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          options={[
            { value: '', label: 'Type: All' },
            { value: 'coding', label: 'Coding' },
            { value: 'non_coding', label: 'Non-Coding' },
          ]}
        />
        <Select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value)}
          options={[
            { value: '', label: 'Priority: All' },
            { value: 'high', label: 'High' },
            { value: 'medium', label: 'Medium' },
            { value: 'low', label: 'Low' },
          ]}
        />
      </SearchFilterBar>

      <KanbanBoard
        tasks={tasks}
        isLoading={isLoading}
        error={error}
        showRepoBadge
        onRetry={() => void refetch()}
        onStatusChange={handleStatusChange}
        onEditTask={(t) => {
          setEditingTask(t);
          setTaskModalOpen(true);
        }}
        onDeleteTask={setDeletingTask}
      />

      <TaskFormModal
        isOpen={isTaskModalOpen}
        onClose={() => {
          setTaskModalOpen(false);
          setEditingTask(null);
        }}
        repositories={repositories}
        milestones={milestones}
        editingTask={editingTask}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingTask)}
        title="Delete Task?"
        description={`Hard delete "${deletingTask?.title ?? ''}" from SQLite? Files on disk remain untouched.`}
        confirmLabel="Delete Task"
        variant="danger"
        isLoading={deleteTask.isPending}
        onCancel={() => setDeletingTask(null)}
        onConfirm={async () => {
          if (!deletingTask) return;
          await deleteTask.mutateAsync(deletingTask.id);
          setDeletingTask(null);
        }}
      />
    </div>
  );
}

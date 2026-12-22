import { useState } from 'react';
import type {
  MilestoneWithProgress,
  RepositorySummary,
  Task,
  TaskStatus,
  TaskType,
  TaskWithRepoBadge,
  WorkflowSession,
} from '@shared/contracts';
import { Button, ProgressBar, Select, Tabs } from '@/components/ui';
import { ConfirmDialog, PageHeader, SearchFilterBar, StatusBadge } from '@/components/shared';
import { useDebounce } from '@/hooks/useDebounce';
import { KanbanBoard } from '@/features/board/components/KanbanBoard';
import { TaskFormModal } from '@/features/board/components/TaskFormModal';
import { useDeleteTask, useTasks, useUpdateTask } from '@/features/board/hooks/useTasks';
import { GitReviewPanel } from '@/features/git-review/components/GitReviewPanel';
import { WorkflowStagesPanel } from '@/features/milestones/components/WorkflowStagesPanel';
import { useMilestone } from '@/features/milestones/hooks/useMilestones';

type MilestoneSubTab = 'board' | 'stages' | 'git';

export interface MilestoneDetailPageProps {
  repository: RepositorySummary;
  repositories: RepositorySummary[];
  milestones: MilestoneWithProgress[];
  milestoneId: string;
  onBackToRepo: () => void;
  onRefreshScan: () => void;
  isScanning: boolean;
  onConfigureStages: () => void;
  activeSession: WorkflowSession | null;
  activeStageName: string;
  onSessionStarted: (session: WorkflowSession, stageName: string) => void;
  onSessionEnded: () => void;
}

/**
 * Milestone detail workspace featuring '>' breadcrumbs, plain black '8/12 Done' + progress bar below title,
 * and Board / Workflow Stages / Git Review sub-tabs.
 * @example
 * <MilestoneDetailPage repository={repo} milestoneId={ms.id} onBackToRepo={back} ... />
 */
export function MilestoneDetailPage({
  repository,
  repositories,
  milestones,
  milestoneId,
  onBackToRepo,
  onRefreshScan,
  isScanning,
  onConfigureStages,
  activeSession,
  activeStageName,
  onSessionStarted,
  onSessionEnded,
}: MilestoneDetailPageProps) {
  const { data: milestone } = useMilestone(milestoneId);
  const [subTab, setSubTab] = useState<MilestoneSubTab>('board');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [isTaskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [deletingTask, setDeletingTask] = useState<TaskWithRepoBadge | null>(null);

  const debouncedSearch = useDebounce(search, 180);
  const { data: tasks = [], isLoading, error, refetch } = useTasks({
    repository_id: repository.id,
    milestone_id: milestoneId,
    task_type: (typeFilter || undefined) as TaskType | undefined,
    search: debouncedSearch || undefined,
  });

  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();

  const isWorkflow = milestone?.milestone_type === 'workflow';
  const subTabs: Array<{ key: MilestoneSubTab; label: string }> = isWorkflow
    ? [
        { key: 'board', label: 'Board' },
        { key: 'stages', label: 'Workflow Stages' },
        { key: 'git', label: 'Git Review' },
      ]
    : [
        { key: 'board', label: 'Board' },
        { key: 'git', label: 'Git Review' },
      ];

  const activeSessionForMilestone =
    activeSession && activeSession.milestone_id === milestoneId ? activeSession : null;
  const effectiveSubTab: MilestoneSubTab = subTab;

  return (
    <div className="flex flex-col gap-5 p-8">
      <div className="flex flex-col gap-2">
        <PageHeader
          breadcrumbs={[
            { label: repository.name, onClick: onBackToRepo },
            { label: 'Milestones', onClick: onBackToRepo },
            { label: milestone?.title ?? '...' },
          ]}
          title={milestone?.title ?? 'Milestone'}
          titleMeta={
            milestone ? (
              <StatusBadge
                tone="foreground"
                label={milestone.milestone_type === 'workflow' ? 'Workflow' : 'Quick/Fix'}
                className="font-medium text-sm"
              />
            ) : null
          }
          actions={
            <>
              <Button variant="secondary" isLoading={isScanning} onClick={onRefreshScan}>
                Refresh
              </Button>
              <Button
                onClick={() => {
                  setEditingTask(null);
                  setTaskModalOpen(true);
                }}
              >
                + Add Task
              </Button>
            </>
          }
        />

        {milestone ? (
          <div className="flex items-center gap-3 pt-0.5">
            <span className="text-xs font-semibold text-foreground">
              {milestone.done_tasks}/{milestone.total_tasks} Done
            </span>
            <ProgressBar percent={milestone.progress_pct} className="w-44" />
            <span className="text-xs font-medium text-muted-foreground">
              {milestone.progress_pct}%
            </span>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs items={subTabs} activeKey={effectiveSubTab} onChange={setSubTab} />

        {effectiveSubTab === 'board' ? (
          <SearchFilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Search tasks or paths..."
            showReset={Boolean(typeFilter)}
            onReset={() => {
              setSearch('');
              setTypeFilter('');
            }}
          >
            <Select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              options={[
                { value: '', label: 'Type: All' },
                { value: 'coding', label: 'Coding' },
                { value: 'non_coding', label: 'Non-Coding' },
              ]}
            />
          </SearchFilterBar>
        ) : null}
      </div>

      {effectiveSubTab === 'board' ? (
        <KanbanBoard
          tasks={tasks}
          isLoading={isLoading}
          error={error}
          onRetry={() => void refetch()}
          onStatusChange={(t, status: TaskStatus) => updateTask.mutate({ id: t.id, status })}
          onEditTask={(t) => {
            setEditingTask(t);
            setTaskModalOpen(true);
          }}
          onDeleteTask={setDeletingTask}
          emptyAction={
            <Button
              onClick={() => {
                setEditingTask(null);
                setTaskModalOpen(true);
              }}
            >
              + Add Task
            </Button>
          }
        />
      ) : null}

      {effectiveSubTab === 'stages' && isWorkflow ? (
        <WorkflowStagesPanel
          repositoryId={repository.id}
          repoRootPath={repository.root_path}
          milestoneId={milestoneId}
          onConfigureStages={onConfigureStages}
          activeSession={activeSessionForMilestone}
          activeStageName={activeStageName}
          onSessionStarted={(session, stageName) => {
            setSubTab('stages');
            onSessionStarted(session, stageName);
          }}
          onSessionEnded={onSessionEnded}
        />
      ) : null}

      {effectiveSubTab === 'git' ? <GitReviewPanel milestoneId={milestoneId} /> : null}

      <TaskFormModal
        isOpen={isTaskModalOpen}
        onClose={() => {
          setTaskModalOpen(false);
          setEditingTask(null);
        }}
        repositories={repositories}
        milestones={milestones}
        defaultRepositoryId={repository.id}
        defaultMilestoneId={milestoneId}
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

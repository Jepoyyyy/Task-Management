import { useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type {
  CachedFile,
  FolderCategory,
  MilestoneWithProgress,
  RepositorySummary,
  ScanResult,
  Task,
  TaskPriority,
  TaskStatus,
  TaskType,
  TaskWithRepoBadge,
  WorkflowSession,
} from '@shared/contracts';
import { Button, Select, Tabs } from '@/components/ui';
import { AsyncStateBoundary, ConfirmDialog, PageHeader, SearchFilterBar } from '@/components/shared';
import { useDebounce } from '@/hooks/useDebounce';
import { KanbanBoard } from '@/features/board/components/KanbanBoard';
import { TaskFormModal } from '@/features/board/components/TaskFormModal';
import { useDeleteTask, useTasks, useUpdateTask } from '@/features/board/hooks/useTasks';
import { FolderExplorerView } from '@/features/explorer/components/FolderExplorerView';
import { PartialSkipBanner } from '@/features/explorer/components/PartialSkipBanner';
import { CreateMilestoneModal } from '@/features/milestones/components/CreateMilestoneModal';
import { MilestoneCard } from '@/features/milestones/components/MilestoneCard';
import { useDeleteMilestone, useMilestones } from '@/features/milestones/hooks/useMilestones';
import { EditRepoPathModal } from '@/features/repositories/components/EditRepoPathModal';
import { MissingRepoBanner } from '@/features/repositories/components/MissingRepoBanner';
import { useDeleteRepository, useScanRepository } from '@/features/repositories/hooks/useRepositories';
import { MilestoneDetailPage } from './MilestoneDetailPage';

type WorkspaceTab = 'milestones' | 'board' | 'explorer';

export interface RepositoryWorkspacePageProps {
  repository: RepositorySummary;
  repositories: RepositorySummary[];
  allMilestones: MilestoneWithProgress[];
  onDeletedRepo: () => void;
  onConfigureStages: () => void;
  activeSession: WorkflowSession | null;
  activeStageName: string;
  onSessionStarted: (session: WorkflowSession, stageName: string) => void;
  onSessionEnded: () => void;
}

/**
 * Main Repository Workspace executing Lazy Auto-Scan on selection (D-019) with 3 tabs:
 * Milestones, All Tasks Board, and read-only Folder Explorer.
 * @example
 * <RepositoryWorkspacePage repository={repo} repositories={repos} allMilestones={ms} ... />
 */
export function RepositoryWorkspacePage({
  repository,
  repositories,
  allMilestones,
  onDeletedRepo,
  onConfigureStages,
  activeSession,
  activeStageName,
  onSessionStarted,
  onSessionEnded,
}: RepositoryWorkspacePageProps) {
  const [tab, setTab] = useState<WorkspaceTab>('milestones');
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string | null>(null);
  const [lastScan, setLastScan] = useState<ScanResult | null>(null);
  const [isNewMilestoneOpen, setNewMilestoneOpen] = useState(false);
  const [isEditPathOpen, setEditPathOpen] = useState(false);
  const [isDeleteRepoOpen, setDeleteRepoOpen] = useState(false);
  const [deletingMilestone, setDeletingMilestone] = useState<MilestoneWithProgress | null>(null);

  const [boardSearch, setBoardSearch] = useState('');
  const [boardMilestoneFilter, setBoardMilestoneFilter] = useState('');
  const [boardTypeFilter, setBoardTypeFilter] = useState('');
  const [boardPriorityFilter, setBoardPriorityFilter] = useState('');
  const [isTaskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [deletingTask, setDeletingTask] = useState<TaskWithRepoBadge | null>(null);
  const [linkedFilePreset, setLinkedFilePreset] = useState<{
    path: string;
    category: FolderCategory;
  } | null>(null);

  const debouncedSearch = useDebounce(boardSearch, 180);
  const scanRepo = useScanRepository();
  const deleteRepo = useDeleteRepository();
  const deleteMilestone = useDeleteMilestone();
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();

  const { data: milestones = [], isLoading: loadingMs, error: msError, refetch: refetchMs } = useMilestones(
    repository.id
  );
  const { data: tasks = [], isLoading: loadingTasks, error: tasksError, refetch: refetchTasks } = useTasks({
    repository_id: repository.id,
    milestone_id: boardMilestoneFilter || undefined,
    task_type: (boardTypeFilter || undefined) as TaskType | undefined,
    priority: (boardPriorityFilter || undefined) as TaskPriority | undefined,
    search: debouncedSearch || undefined,
  });

  // Trigger Lazy Auto-Scan when clicking/switching to this Repository (D-019, BR-03)
  const lastTriggeredRepoRef = useRef<string | null>(null);
  useEffect(() => {
    setSelectedMilestoneId(null);
    setTab('milestones');
    setBoardMilestoneFilter('');
    setBoardTypeFilter('');
    setBoardPriorityFilter('');
    if (lastTriggeredRepoRef.current !== repository.id) {
      lastTriggeredRepoRef.current = repository.id;
      scanRepo.mutate(repository.id, {
        onSuccess: (res) => setLastScan(res),
      });
    }
  }, [repository.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleRefreshScan = () => {
    scanRepo.mutate(repository.id, {
      onSuccess: (res) => setLastScan(res),
    });
  };

  if (selectedMilestoneId) {
    return (
      <MilestoneDetailPage
        repository={repository}
        repositories={repositories}
        milestones={allMilestones}
        milestoneId={selectedMilestoneId}
        onBackToRepo={() => setSelectedMilestoneId(null)}
        onRefreshScan={handleRefreshScan}
        isScanning={scanRepo.isPending}
        onConfigureStages={onConfigureStages}
        activeSession={activeSession}
        activeStageName={activeStageName}
        onSessionStarted={onSessionStarted}
        onSessionEnded={onSessionEnded}
      />
    );
  }

  const handleLinkFileToTask = (file: CachedFile) => {
    const isCode = file.category === 'workspace';
    setEditingTask(null);
    setLinkedFilePreset({
      path: file.relative_path,
      category: (isCode ? 'workspace' : (file.category as FolderCategory)) || 'docs',
    });
    setTaskModalOpen(true);
  };

  const skippedCount = lastScan?.skipped_markdown_count ?? repository.last_scan_skipped_count;

  return (
    <div className="flex flex-col gap-5 p-8">
      <PageHeader
        title={repository.name}
        subtitle={<span className="font-mono">{repository.root_path}</span>}
        actions={
          <>
            <Button variant="secondary" isLoading={scanRepo.isPending} onClick={handleRefreshScan}>
              Refresh Scan
            </Button>
            <Button onClick={() => setNewMilestoneOpen(true)}>+ New Milestone</Button>
            <Button
              variant="ghost"
              aria-label="Delete repository"
              onClick={() => setDeleteRepoOpen(true)}
            >
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </>
        }
      />

      {repository.is_path_missing ? (
        <MissingRepoBanner repository={repository} onEditPath={() => setEditPathOpen(true)} />
      ) : null}

      <PartialSkipBanner skippedCount={skippedCount} skippedFiles={lastScan?.skipped_files} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          items={[
            { key: 'milestones', label: `Milestones (${milestones.length})` },
            { key: 'board', label: `All Tasks Board (${repository.task_count})` },
            { key: 'explorer', label: 'Folder Explorer' },
          ]}
          activeKey={tab}
          onChange={setTab}
        />

        {tab === 'board' ? (
          <Button
            size="sm"
            onClick={() => {
              setEditingTask(null);
              setLinkedFilePreset(null);
              setTaskModalOpen(true);
            }}
          >
            + Add Task
          </Button>
        ) : null}
      </div>

      {tab === 'milestones' ? (
        <AsyncStateBoundary
          isLoading={loadingMs}
          error={msError}
          isEmpty={milestones.length === 0}
          emptyTitle="No milestones in this repository yet"
          emptyDescription="Create a Workflow Milestone or Quick/Fix Milestone, or add Markdown checklists to auto-discover milestones."
          emptyAction={<Button onClick={() => setNewMilestoneOpen(true)}>+ New Milestone</Button>}
          onRetry={() => void refetchMs()}
        >
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {milestones.map((ms) => (
              <MilestoneCard
                key={ms.id}
                milestone={ms}
                onOpen={(m) => setSelectedMilestoneId(m.id)}
                onDelete={setDeletingMilestone}
              />
            ))}
          </div>
        </AsyncStateBoundary>
      ) : null}

      {tab === 'board' ? (
        <div className="flex flex-col gap-4">
          <SearchFilterBar
            searchValue={boardSearch}
            onSearchChange={setBoardSearch}
            searchPlaceholder="Search repository tasks or paths..."
            showReset={Boolean(boardMilestoneFilter || boardTypeFilter || boardPriorityFilter)}
            onReset={() => {
              setBoardSearch('');
              setBoardMilestoneFilter('');
              setBoardTypeFilter('');
              setBoardPriorityFilter('');
            }}
            actions={
              <span className="text-xs font-medium text-muted-foreground">
                Showing {tasks.length} tasks
              </span>
            }
          >
            <Select
              value={boardMilestoneFilter}
              onChange={(e) => setBoardMilestoneFilter(e.target.value)}
              options={[
                { value: '', label: `Milestone: All (${milestones.length})` },
                ...milestones.map((m) => ({ value: m.id, label: m.title })),
              ]}
            />
            <Select
              value={boardTypeFilter}
              onChange={(e) => setBoardTypeFilter(e.target.value)}
              options={[
                { value: '', label: 'Type: All' },
                { value: 'coding', label: 'Coding' },
                { value: 'non_coding', label: 'Non-Coding' },
              ]}
            />
            <Select
              value={boardPriorityFilter}
              onChange={(e) => setBoardPriorityFilter(e.target.value)}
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
            isLoading={loadingTasks}
            error={tasksError}
            onRetry={() => void refetchTasks()}
            onStatusChange={(t, status: TaskStatus) => updateTask.mutate({ id: t.id, status })}
            onEditTask={(t) => {
              setEditingTask(t);
              setTaskModalOpen(true);
            }}
            onDeleteTask={setDeletingTask}
          />
        </div>
      ) : null}

      {tab === 'explorer' ? (
        <FolderExplorerView
          repositoryId={repository.id}
          repoRootPath={repository.root_path}
          onCreateTaskFromFile={handleLinkFileToTask}
          onMappingsUpdated={handleRefreshScan}
        />
      ) : null}

      <CreateMilestoneModal
        repositoryId={repository.id}
        isOpen={isNewMilestoneOpen}
        onClose={() => setNewMilestoneOpen(false)}
      />

      <EditRepoPathModal
        repository={isEditPathOpen ? repository : null}
        onClose={() => setEditPathOpen(false)}
      />

      <TaskFormModal
        isOpen={isTaskModalOpen}
        onClose={() => {
          setTaskModalOpen(false);
          setEditingTask(null);
          setLinkedFilePreset(null);
        }}
        repositories={repositories}
        milestones={allMilestones}
        defaultRepositoryId={repository.id}
        defaultTargetPath={linkedFilePreset?.path}
        defaultTaskType={
          linkedFilePreset
            ? linkedFilePreset.category === 'workspace'
              ? 'coding'
              : 'non_coding'
            : 'coding'
        }
        defaultFolderCategory={linkedFilePreset?.category ?? 'docs'}
        editingTask={editingTask}
      />

      <ConfirmDialog
        isOpen={isDeleteRepoOpen}
        title={`Delete Repository '${repository.name}'?`}
        description={`Hard deletes repository metadata, ${repository.milestone_count} milestones, and ${repository.task_count} tasks from SQLite only. Zero files on disk will be modified or deleted.`}
        confirmLabel="Delete from SQLite"
        variant="danger"
        isLoading={deleteRepo.isPending}
        onCancel={() => setDeleteRepoOpen(false)}
        onConfirm={async () => {
          await deleteRepo.mutateAsync(repository.id);
          setDeleteRepoOpen(false);
          onDeletedRepo();
        }}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingMilestone)}
        title={`Delete Milestone '${deletingMilestone?.title ?? ''}'?`}
        description="Hard deletes this milestone and all of its tasks from SQLite only. Files on disk remain untouched."
        confirmLabel="Delete Milestone"
        variant="danger"
        isLoading={deleteMilestone.isPending}
        onCancel={() => setDeletingMilestone(null)}
        onConfirm={async () => {
          if (!deletingMilestone) return;
          await deleteMilestone.mutateAsync(deletingMilestone.id);
          setDeletingMilestone(null);
        }}
      />

      <ConfirmDialog
        isOpen={Boolean(deletingTask)}
        title="Delete Task?"
        description={`Hard delete "${deletingTask?.title ?? ''}" from SQLite?`}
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

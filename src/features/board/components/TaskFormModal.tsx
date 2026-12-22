import { useEffect, useRef, useState, type FormEvent } from 'react';
import type {
  FolderCategory,
  MilestoneWithProgress,
  RepositorySummary,
  Task,
  TaskPriority,
  TaskType,
} from '@shared/contracts';
import { Button, Input, Select, Tabs, Textarea } from '@/components/ui';
import { FormField, FormModal } from '@/components/shared';
import { useCreateTask, useUpdateTask } from '../hooks/useTasks';

const CATEGORY_OPTIONS = [
  { value: 'assets', label: 'Assets' },
  { value: 'workflows', label: 'Workflows' },
  { value: 'documentation', label: 'Documentation' },
  { value: 'code_repo', label: 'Code Repo' },
  { value: 'agents', label: '.agents' },
  { value: 'custom', label: 'Custom' },
];

const PRIORITY_OPTIONS = [
  { value: '', label: 'None' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
];

export interface TaskFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  repositories: RepositorySummary[];
  milestones: MilestoneWithProgress[];
  defaultRepositoryId?: string;
  defaultMilestoneId?: string;
  defaultTargetPath?: string;
  defaultTaskType?: TaskType;
  defaultFolderCategory?: FolderCategory;
  editingTask?: Task | null;
}

/**
 * Create/Edit Task modal enforcing strict Coding target_path disk validation and minimal required fields.
 * @example
 * <TaskFormModal isOpen={open} onClose={close} repositories={repos} milestones={ms} defaultRepositoryId={repo.id} />
 */
export function TaskFormModal({
  isOpen,
  onClose,
  repositories,
  milestones,
  defaultRepositoryId,
  defaultMilestoneId,
  defaultTargetPath,
  defaultTaskType = 'coding',
  defaultFolderCategory = 'documentation',
  editingTask = null,
}: TaskFormModalProps) {
  const [repositoryId, setRepositoryId] = useState(defaultRepositoryId ?? repositories[0]?.id ?? '');
  const [milestoneId, setMilestoneId] = useState(defaultMilestoneId ?? '');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [taskType, setTaskType] = useState<TaskType>(defaultTaskType);
  const [targetPath, setTargetPath] = useState('');
  const [folderCategory, setFolderCategory] = useState<FolderCategory>(defaultFolderCategory);
  const [priority, setPriority] = useState<string>('');
  const [dueDate, setDueDate] = useState('');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [pathError, setPathError] = useState<string | null>(null);

  const wasOpenRef = useRef(false);
  const lastEditingIdRef = useRef<string | null>(null);

  const createTask = useCreateTask();
  const updateTask = useUpdateTask();

  useEffect(() => {
    const justOpened = isOpen && !wasOpenRef.current;
    const editingChanged = isOpen && (editingTask?.id ?? null) !== lastEditingIdRef.current;
    wasOpenRef.current = isOpen;
    lastEditingIdRef.current = isOpen ? (editingTask?.id ?? null) : null;

    if (!justOpened && !editingChanged) return;

    setTitleError(null);
    setPathError(null);
    if (editingTask) {
      setRepositoryId(editingTask.repository_id);
      setMilestoneId(editingTask.milestone_id);
      setTitle(editingTask.title);
      setDescription(editingTask.description);
      setTaskType(editingTask.task_type);
      setTargetPath(editingTask.target_path ?? '');
      setFolderCategory((editingTask.folder_category as FolderCategory) ?? 'documentation');
      setPriority(editingTask.priority ?? '');
      setDueDate(editingTask.due_date ?? '');
    } else {
      const nextRepoId = defaultRepositoryId ?? repositories[0]?.id ?? '';
      const existingDefaultMs = milestones.find(
        (m) => m.repository_id === nextRepoId && (m.is_default || m.slug === 'general')
      );
      setRepositoryId(nextRepoId);
      setMilestoneId(defaultMilestoneId ?? existingDefaultMs?.id ?? '');
      setTitle('');
      setDescription('');
      setTaskType(defaultTaskType);
      setTargetPath(defaultTargetPath ?? '');
      setFolderCategory(defaultFolderCategory);
      setPriority('');
      setDueDate('');
    }
  }, [
    isOpen,
    editingTask,
    defaultRepositoryId,
    defaultMilestoneId,
    defaultTargetPath,
    defaultTaskType,
    defaultFolderCategory,
    repositories,
    milestones,
  ]);

  const repoMilestones = milestones.filter((m) => m.repository_id === repositoryId);
  const hasDefaultGeneral = repoMilestones.some((m) => m.is_default || m.slug === 'general');
  const activeRepo = repositories.find((r) => r.id === repositoryId);
  const activeMilestone = repoMilestones.find((m) => m.id === milestoneId);

  const handleBrowsePath = async (mode: 'file' | 'folder') => {
    const picked = await window.rtm?.dialog.pickPath(mode, activeRepo?.root_path);
    if (picked) {
      if (activeRepo && picked.startsWith(`${activeRepo.root_path}/`)) {
        setTargetPath(picked.slice(activeRepo.root_path.length + 1));
      } else {
        setTargetPath(picked);
      }
      setPathError(null);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setTitleError(null);
    setPathError(null);
    if (!title.trim() || title.trim().length > 200) {
      setTitleError('Title must be between 1 and 200 characters.');
      return;
    }
    if (taskType === 'coding' && !targetPath.trim()) {
      setPathError('Coding tasks require an existing target file or folder path on disk.');
      return;
    }

    try {
      const priorityVal = (priority || null) as TaskPriority | null;
      if (editingTask) {
        await updateTask.mutateAsync({
          id: editingTask.id,
          milestone_id: milestoneId || editingTask.milestone_id,
          title: title.trim(),
          description: description.trim(),
          task_type: taskType,
          target_path: taskType === 'coding' ? targetPath.trim() : targetPath.trim() || null,
          folder_category: taskType === 'non_coding' ? folderCategory : 'code_repo',
          priority: priorityVal,
          due_date: dueDate.trim() || null,
        });
      } else {
        await createTask.mutateAsync({
          repository_id: repositoryId,
          milestone_id: milestoneId || undefined,
          title: title.trim(),
          description: description.trim(),
          task_type: taskType,
          target_path: taskType === 'coding' ? targetPath.trim() : targetPath.trim() || null,
          folder_category: taskType === 'non_coding' ? folderCategory : 'code_repo',
          priority: priorityVal,
          due_date: dueDate.trim() || null,
        });
      }
      onClose();
    } catch (err) {
      setPathError(err instanceof Error ? err.message : 'Failed to save task');
    }
  };

  return (
    <FormModal
      isOpen={isOpen}
      title={editingTask ? 'Edit Task' : 'Create New Task'}
      headerMeta={
        activeMilestone ? (
          <span className="text-xs font-medium text-foreground">
            Milestone: {activeMilestone.title}
          </span>
        ) : null
      }
      onClose={onClose}
      onSubmit={handleSubmit}
      isSubmitting={createTask.isPending || updateTask.isPending}
      submitLabel={editingTask ? 'Save Task' : 'Create Task'}
    >
      {!editingTask && repositories.length > 1 && !defaultRepositoryId ? (
        <FormField label="Repository" required>
          <Select
            className="w-full"
            value={repositoryId}
            onChange={(e) => {
              setRepositoryId(e.target.value);
              setMilestoneId('');
            }}
            options={repositories.map((r) => ({ value: r.id, label: r.name }))}
          />
        </FormField>
      ) : null}

      <FormField label="Milestone" hint="Defaults to General if left empty.">
        <Select
          className="w-full"
          value={milestoneId}
          onChange={(e) => setMilestoneId(e.target.value)}
          options={
            hasDefaultGeneral
              ? repoMilestones.map((m) => ({ value: m.id, label: m.title }))
              : [
                  { value: '', label: 'General (Default)' },
                  ...repoMilestones.map((m) => ({ value: m.id, label: m.title })),
                ]
          }
        />
      </FormField>

      <FormField label="Title (1–200 characters)" required error={titleError}>
        <Input
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            setTitleError(null);
          }}
          placeholder="Concise, actionable task title..."
          maxLength={200}
          invalid={!!titleError}
        />
      </FormField>

      <FormField label="Task Type" required>
        <Tabs
          items={[
            { key: 'coding', label: 'Coding (Strict Disk Path)' },
            { key: 'non_coding', label: 'Non-Coding (Repo Category)' },
          ]}
          activeKey={taskType}
          onChange={setTaskType}
        />
      </FormField>

      {taskType === 'coding' ? (
        <FormField
          label="Target Path (Relative inside repo OR Absolute external path)"
          required
          error={pathError}
          hint="Must exist on disk so AI agents and Git Diff Review map accurately."
        >
          <div className="flex gap-2">
            <Input
              value={targetPath}
              onChange={(e) => {
                setTargetPath(e.target.value);
                setPathError(null);
              }}
              placeholder="src/services/scanner.ts or /abs/path"
              mono
              invalid={!!pathError}
            />
            <Button variant="secondary" size="sm" onClick={() => void handleBrowsePath('file')}>
              File
            </Button>
            <Button variant="secondary" size="sm" onClick={() => void handleBrowsePath('folder')}>
              Folder
            </Button>
          </div>
        </FormField>
      ) : (
        <FormField label="Repository Folder Category" required error={pathError}>
          <Select
            className="w-full"
            value={folderCategory}
            onChange={(e) => {
              setFolderCategory(e.target.value as FolderCategory);
              setPathError(null);
            }}
            options={CATEGORY_OPTIONS}
          />
        </FormField>
      )}

      <div className="grid grid-cols-2 gap-3">
        <FormField label="Priority (Optional)">
          <Select
            className="w-full"
            value={priority}
            onChange={(e) => setPriority(e.target.value)}
            options={PRIORITY_OPTIONS}
          />
        </FormField>
        <FormField label="Due Date (Optional)">
          <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} mono />
        </FormField>
      </div>

      <FormField label="Description (Optional)">
        <Textarea
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Notes or acceptance details..."
        />
      </FormField>
    </FormModal>
  );
}

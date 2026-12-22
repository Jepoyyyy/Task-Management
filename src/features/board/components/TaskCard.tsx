import { useDraggable } from '@dnd-kit/core';
import { ArrowRight, GripVertical, Pencil, Trash2 } from 'lucide-react';
import type { TaskStatus, TaskWithRepoBadge } from '@shared/contracts';
import { Card } from '@/components/ui';
import { StatusBadge } from '@/components/shared';

const PRIORITY_META = {
  high: { label: 'Priority : High', tone: 'danger' as const },
  medium: { label: 'Priority : Med', tone: 'warning' as const },
  low: { label: 'Priority : Low', tone: 'neutral' as const },
};

const NEXT_STATUS: Record<TaskStatus, TaskStatus> = {
  todo: 'in_progress',
  in_progress: 'done',
  done: 'todo',
};

export interface TaskCardProps {
  task: TaskWithRepoBadge;
  showRepoBadge?: boolean;
  onStatusChange: (task: TaskWithRepoBadge, status: TaskStatus) => void;
  onEdit: (task: TaskWithRepoBadge) => void;
  onDelete: (task: TaskWithRepoBadge) => void;
}

/**
 * Minimalist Warm Kanban task card matching TaskSelf FigCraft review:
 * plain-text index & Priority, mono path chip, zero Kode/Non-Kode clutter.
 * @example
 * <TaskCard task={task} showRepoBadge onStatusChange={move} onEdit={edit} onDelete={del} />
 */
export function TaskCard({
  task,
  showRepoBadge = false,
  onStatusChange,
  onEdit,
  onDelete,
}: TaskCardProps) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task.id,
    data: { task },
  });

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` }
    : undefined;

  const priorityInfo = task.priority ? PRIORITY_META[task.priority] : null;
  const categoryLabelMap: Record<string, string> = {
    workspace: 'WorkSpace',
    docs: 'docs',
    custom: 'Custom',
  };
  const pathText =
    task.task_type === 'coding'
      ? task.target_path || 'No target path'
      : task.target_path
        ? task.target_path
        : `Category: ${categoryLabelMap[task.folder_category ?? 'docs'] ?? task.folder_category ?? 'docs'}`;

  return (
    <div ref={setNodeRef} style={style} className={isDragging ? 'opacity-60 z-30' : ''}>
      <Card padding="sm" className="group flex flex-col gap-2.5 transition-colors hover:border-input">
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <button
              type="button"
              aria-label="Drag task"
              className="cursor-grab text-subtle-foreground hover:text-foreground"
              {...listeners}
              {...attributes}
            >
              <GripVertical className="h-3.5 w-3.5" />
            </button>
            {task.task_index ? (
              <span className="text-xs font-bold text-foreground font-sans">{task.task_index}</span>
            ) : null}
            {priorityInfo ? (
              <StatusBadge tone={priorityInfo.tone} label={priorityInfo.label} />
            ) : null}
            {showRepoBadge ? (
              <StatusBadge tone="info" label={task.repository_name} />
            ) : null}
          </div>

          <div className="flex items-center gap-1 opacity-0 transition-opacity group-hover:opacity-100">
            <button
              type="button"
              title="Move to next column"
              aria-label="Move to next column"
              onClick={() => onStatusChange(task, NEXT_STATUS[task.status])}
              className="rounded-control p-1 text-subtle-foreground hover:bg-muted hover:text-primary"
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Edit task"
              aria-label="Edit task"
              onClick={() => onEdit(task)}
              className="rounded-control p-1 text-subtle-foreground hover:bg-muted hover:text-foreground"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              title="Delete task"
              aria-label="Delete task"
              onClick={() => onDelete(task)}
              className="rounded-control p-1 text-subtle-foreground hover:bg-muted hover:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <p className="text-sm font-semibold text-foreground leading-snug">{task.title}</p>

        <div className="rounded-control border border-border bg-background px-2.5 py-1.5">
          <p className="truncate font-mono text-xs text-muted-foreground" title={pathText}>
            {pathText}
          </p>
        </div>

        {task.is_target_missing || task.is_source_removed ? (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {task.is_target_missing ? (
              <StatusBadge tone="danger" label="Target path missing" />
            ) : null}
            {task.is_source_removed ? (
              <StatusBadge tone="warning" label="Source removed" />
            ) : null}
          </div>
        ) : null}
      </Card>
    </div>
  );
}

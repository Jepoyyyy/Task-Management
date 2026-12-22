import { DndContext, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import type { TaskStatus, TaskWithRepoBadge } from '@shared/contracts';
import { AsyncStateBoundary } from '@/components/shared';
import { KanbanColumn } from './KanbanColumn';

const COLUMNS: Array<{ status: TaskStatus; title: string }> = [
  { status: 'todo', title: 'Todo' },
  { status: 'in_progress', title: 'In Progress' },
  { status: 'done', title: 'Done' },
];

export interface KanbanBoardProps {
  tasks: TaskWithRepoBadge[];
  isLoading?: boolean;
  error?: Error | string | null;
  showRepoBadge?: boolean;
  onRetry?: () => void;
  onStatusChange: (task: TaskWithRepoBadge, nextStatus: TaskStatus) => void;
  onEditTask: (task: TaskWithRepoBadge) => void;
  onDeleteTask: (task: TaskWithRepoBadge) => void;
  emptyAction?: React.ReactNode;
}

/**
 * 3-column Kanban Board (Todo / In Progress / Done) with free drag-and-drop transitions.
 * @example
 * <KanbanBoard tasks={tasks} isLoading={isLoading} onStatusChange={move} onEditTask={edit} onDeleteTask={del} />
 */
export function KanbanBoard({
  tasks,
  isLoading = false,
  error = null,
  showRepoBadge = false,
  onRetry,
  onStatusChange,
  onEditTask,
  onDeleteTask,
  emptyAction,
}: KanbanBoardProps) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over) return;
    const nextStatus = over.id as TaskStatus;
    const dragged = tasks.find((t) => t.id === active.id);
    if (!dragged || dragged.status === nextStatus) return;
    onStatusChange(dragged, nextStatus);
  };

  return (
    <AsyncStateBoundary
      isLoading={isLoading}
      error={error}
      isEmpty={tasks.length === 0}
      emptyTitle="No tasks yet"
      emptyDescription="Add a coding or non-coding task, or run Lazy Auto-Scan to import Markdown checklists."
      emptyAction={emptyAction}
      onRetry={onRetry}
    >
      <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {COLUMNS.map((col) => (
            <KanbanColumn
              key={col.status}
              status={col.status}
              title={col.title}
              tasks={tasks.filter((t) => t.status === col.status)}
              showRepoBadge={showRepoBadge}
              onStatusChange={onStatusChange}
              onEdit={onEditTask}
              onDelete={onDeleteTask}
            />
          ))}
        </div>
      </DndContext>
    </AsyncStateBoundary>
  );
}

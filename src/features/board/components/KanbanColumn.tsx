import { useDroppable } from '@dnd-kit/core';
import type { TaskStatus, TaskWithRepoBadge } from '@shared/contracts';
import { TaskCard } from './TaskCard';

export interface KanbanColumnProps {
  status: TaskStatus;
  title: string;
  tasks: TaskWithRepoBadge[];
  showRepoBadge?: boolean;
  onStatusChange: (task: TaskWithRepoBadge, status: TaskStatus) => void;
  onEdit: (task: TaskWithRepoBadge) => void;
  onDelete: (task: TaskWithRepoBadge) => void;
}

/**
 * Droppable Kanban column tray on Warm Stone sidebar surface.
 * @example
 * <KanbanColumn status="todo" title="Todo" tasks={todoTasks} onStatusChange={move} onEdit={edit} onDelete={del} />
 */
export function KanbanColumn({
  status,
  title,
  tasks,
  showRepoBadge = false,
  onStatusChange,
  onEdit,
  onDelete,
}: KanbanColumnProps) {
  const { setNodeRef, isOver } = useDroppable({ id: status });

  return (
    <div
      ref={setNodeRef}
      className={[
        'flex min-h-[26rem] flex-col gap-2.5 rounded-card border bg-sidebar p-3 transition-colors',
        isOver ? 'border-primary bg-primary-subtle/40' : 'border-border',
      ].join(' ')}
    >
      <div className="flex items-center justify-between px-1 pb-1">
        <h3 className="text-sm font-bold text-foreground">{title}</h3>
        <span className="text-xs font-semibold text-muted-foreground">{tasks.length}</span>
      </div>

      <div className="flex flex-col gap-2.5">
        {tasks.map((task) => (
          <TaskCard
            key={task.id}
            task={task}
            showRepoBadge={showRepoBadge}
            onStatusChange={onStatusChange}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ))}
        {tasks.length === 0 ? (
          <div className="rounded-control border border-dashed border-border px-3 py-6 text-center text-xs text-subtle-foreground">
            Drop tasks here
          </div>
        ) : null}
      </div>
    </div>
  );
}

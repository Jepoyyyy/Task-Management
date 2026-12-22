import { Trash2 } from 'lucide-react';
import type { MilestoneWithProgress } from '@shared/contracts';
import { Card, ProgressBar } from '@/components/ui';
import { StatusBadge } from '@/components/shared';

export interface MilestoneCardProps {
  milestone: MilestoneWithProgress;
  onOpen: (milestone: MilestoneWithProgress) => void;
  onDelete?: (milestone: MilestoneWithProgress) => void;
}

/**
 * Warm Minimalist Milestone card with plain black type, plain colored status, and justify-between footer.
 * @example
 * <MilestoneCard milestone={ms} onOpen={openDetail} onDelete={confirmDelete} />
 */
export function MilestoneCard({ milestone, onOpen, onDelete }: MilestoneCardProps) {
  const typeLabel = milestone.milestone_type === 'workflow' ? 'Workflow' : 'Quick/Fix';
  const isCompleted = milestone.derived_status === 'completed';

  return (
    <Card
      padding="md"
      className="flex flex-col gap-3 transition-colors hover:border-input cursor-pointer"
      onClick={() => onOpen(milestone)}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-2.5 min-w-0">
          <h3 className="text-base font-bold text-foreground truncate">{milestone.title}</h3>
          <StatusBadge tone="foreground" label={typeLabel} className="font-medium" />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <StatusBadge
            tone={isCompleted ? 'success' : 'warning'}
            label={isCompleted ? 'Completed' : 'Active'}
          />
          {onDelete && !milestone.is_default ? (
            <button
              type="button"
              aria-label={`Delete milestone ${milestone.title}`}
              onClick={(e) => {
                e.stopPropagation();
                onDelete(milestone);
              }}
              className="rounded-control p-1 text-subtle-foreground hover:bg-muted hover:text-destructive"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      <p className="font-mono text-xs text-subtle-foreground truncate">
        docs/workflows/{milestone.slug}/
      </p>

      <div className="flex items-center gap-3">
        <ProgressBar percent={milestone.progress_pct} className="flex-1" />
        <span className="shrink-0 text-xs font-semibold text-muted-foreground">
          {milestone.progress_pct}% · {milestone.done_tasks} / {milestone.total_tasks} tasks done
        </span>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border pt-2.5 text-xs">
        <span className="text-subtle-foreground">
          {milestone.is_default
            ? 'Default fallback milestone'
            : milestone.milestone_type === 'workflow'
              ? 'Workflow pipeline enabled'
              : 'Quick fix · no workflow'}
        </span>
        <span className="font-semibold text-primary">
          {milestone.milestone_type === 'workflow'
            ? 'Open Board / Stages / Git Review →'
            : 'Open Board / Git Review →'}
        </span>
      </div>
    </Card>
  );
}

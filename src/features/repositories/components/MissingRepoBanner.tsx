import type { RepositorySummary } from '@shared/contracts';
import { Button, Card } from '@/components/ui';

export interface MissingRepoBannerProps {
  repository: RepositorySummary;
  onEditPath: () => void;
}

/**
 * Outline-only fail-safe missing repository directory banner (red border, red title, black body).
 * @example
 * <MissingRepoBanner repository={repo} onEditPath={openEditModal} />
 */
export function MissingRepoBanner({ repository, onEditPath }: MissingRepoBannerProps) {
  return (
    <Card variant="outline-danger" padding="md" className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex flex-col gap-1.5 min-w-0">
        <p className="text-sm font-bold text-destructive">
          Repository directory &apos;<span className="font-mono">{repository.root_path}</span>&apos; was not found on disk
        </p>
        <p className="text-xs text-foreground leading-relaxed">
          All {repository.task_count} tasks and {repository.milestone_count} milestones in SQLite remain safely preserved. Select the new directory location to resume Lazy Auto-Scan.
        </p>
      </div>
      <Button variant="secondary" size="sm" onClick={onEditPath}>
        Edit Path...
      </Button>
    </Card>
  );
}

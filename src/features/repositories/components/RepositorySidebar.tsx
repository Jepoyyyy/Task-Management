import type { RepositorySummary } from '@shared/contracts';
import { Button } from '@/components/ui';
import { StatusBadge } from '@/components/shared';

export type SidebarSelection =
  | { kind: 'all-repos' }
  | { kind: 'repo'; repositoryId: string }
  | { kind: 'settings' };

export interface RepositorySidebarProps {
  repositories: RepositorySummary[];
  selection: SidebarSelection;
  onSelect: (next: SidebarSelection) => void;
  onOpenAddRepo: () => void;
  totalTaskCount: number;
}

/**
 * Persistent Warm Stone left sidebar for TaskSelf (minimalist heading, no logo box, no footer API box).
 * @example
 * <RepositorySidebar repositories={repos} selection={sel} onSelect={setSel} onOpenAddRepo={open} totalTaskCount={23} />
 */
export function RepositorySidebar({
  repositories,
  selection,
  onSelect,
  onOpenAddRepo,
  totalTaskCount,
}: RepositorySidebarProps) {
  const isAllActive = selection.kind === 'all-repos';
  const isSettingsActive = selection.kind === 'settings';

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col justify-between border-r border-border bg-sidebar px-3.5 py-5">
      <div className="flex flex-col gap-5 overflow-y-auto">
        <div className="px-2">
          <span className="text-base font-bold tracking-tight text-foreground">TaskSelf</span>
        </div>

        <button
          type="button"
          onClick={() => onSelect({ kind: 'all-repos' })}
          className={[
            'flex w-full items-center justify-between rounded-control px-3 py-2 text-sm transition-colors',
            isAllActive
              ? 'bg-card text-primary font-semibold border border-border'
              : 'text-foreground font-medium hover:bg-card/60 border border-transparent',
          ].join(' ')}
        >
          <span>All Repositories</span>
          <span className="text-xs font-medium text-muted-foreground">{totalTaskCount}</span>
        </button>

        <div className="flex flex-col gap-1.5">
          <div className="px-2 pb-1 text-xs font-semibold uppercase tracking-wider text-subtle-foreground">
            Repositories ({repositories.length})
          </div>

          {repositories.map((repo) => {
            const isActive = selection.kind === 'repo' && selection.repositoryId === repo.id;
            return (
              <button
                key={repo.id}
                type="button"
                onClick={() => onSelect({ kind: 'repo', repositoryId: repo.id })}
                className={[
                  'flex w-full items-center justify-between gap-2 rounded-control px-3 py-2 text-left text-sm transition-colors',
                  isActive
                    ? 'bg-card text-primary font-semibold border border-border'
                    : 'text-foreground font-medium hover:bg-card/60 border border-transparent',
                ].join(' ')}
              >
                <span className="truncate">{repo.name}</span>
                {repo.has_active_pty ? (
                  <StatusBadge tone="primary" label="PTY" />
                ) : repo.is_path_missing ? (
                  <StatusBadge tone="danger" label="missing path!" />
                ) : (
                  <span
                    className={[
                      'shrink-0 text-xs',
                      isActive ? 'text-primary font-medium' : 'text-subtle-foreground',
                    ].join(' ')}
                  >
                    {repo.task_count} tasks
                  </span>
                )}
              </button>
            );
          })}

          <div className="pt-2">
            <Button variant="secondary" className="w-full" onClick={onOpenAddRepo}>
              + Add Repository
            </Button>
          </div>
        </div>
      </div>

      <div className="pt-3 border-t border-border/60">
        <button
          type="button"
          onClick={() => onSelect({ kind: 'settings' })}
          className={[
            'flex w-full items-center rounded-control px-3 py-2 text-sm transition-colors',
            isSettingsActive
              ? 'bg-card text-primary font-semibold border border-border'
              : 'text-muted-foreground font-medium hover:text-foreground hover:bg-card/60 border border-transparent',
          ].join(' ')}
        >
          Settings &amp; Workflow Stages
        </button>
      </div>
    </aside>
  );
}

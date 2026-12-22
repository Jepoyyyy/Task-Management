import type { ReactNode } from 'react';

export interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

export interface PageHeaderProps {
  title: ReactNode;
  titleMeta?: ReactNode;
  subtitle?: ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  actions?: ReactNode;
  className?: string;
}

/**
 * Standard page header with '>' breadcrumbs in UI sans font, title, subtitle, and right-aligned actions.
 * @example
 * <PageHeader
 *   breadcrumbs={[{ label: 'Task-Management', onClick: goRepo }, { label: 'repo-task-manager' }]}
 *   title="repo-task-manager"
 *   actions={<Button onClick={openCreate}>+ Add Task</Button>}
 * />
 */
export function PageHeader({
  title,
  titleMeta,
  subtitle,
  breadcrumbs,
  actions,
  className = '',
}: PageHeaderProps) {
  return (
    <header className={['flex flex-wrap items-start justify-between gap-4', className].join(' ')}>
      <div className="flex flex-col gap-1.5 min-w-0">
        {breadcrumbs && breadcrumbs.length > 0 ? (
          <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs font-sans text-subtle-foreground">
            {breadcrumbs.map((bc, idx) => (
              <span key={`${bc.label}-${idx}`} className="inline-flex items-center gap-2">
                {idx > 0 ? <span aria-hidden="true">&gt;</span> : null}
                {bc.onClick ? (
                  <button
                    type="button"
                    onClick={bc.onClick}
                    className="hover:text-foreground transition-colors"
                  >
                    {bc.label}
                  </button>
                ) : (
                  <span className="text-muted-foreground">{bc.label}</span>
                )}
              </span>
            ))}
          </nav>
        ) : null}
        <div className="flex flex-wrap items-baseline gap-3">
          <h1 className="text-2xl font-bold text-foreground tracking-tight">{title}</h1>
          {titleMeta}
        </div>
        {subtitle ? <div className="text-xs text-subtle-foreground">{subtitle}</div> : null}
      </div>
      {actions ? <div className="flex items-center gap-2.5 shrink-0">{actions}</div> : null}
    </header>
  );
}

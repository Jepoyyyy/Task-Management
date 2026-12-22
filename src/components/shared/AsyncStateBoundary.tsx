import type { ReactNode } from 'react';
import { Button, Card, Spinner } from '@/components/ui';

export interface AsyncStateBoundaryProps {
  isLoading?: boolean;
  error?: Error | string | null;
  isEmpty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  onRetry?: () => void;
  loadingFallback?: ReactNode;
  children: ReactNode;
}

/**
 * Declarative 4-state wrapper covering Loading, Error (+ Retry), Empty, and Ready content states.
 * @example
 * <AsyncStateBoundary isLoading={isLoading} error={error} isEmpty={items.length === 0} onRetry={refetch}>
 *   <MilestoneGrid items={items} />
 * </AsyncStateBoundary>
 */
export function AsyncStateBoundary({
  isLoading = false,
  error = null,
  isEmpty = false,
  emptyTitle = 'Nothing here yet',
  emptyDescription,
  emptyAction,
  onRetry,
  loadingFallback,
  children,
}: AsyncStateBoundaryProps) {
  if (isLoading) {
    if (loadingFallback) return <>{loadingFallback}</>;
    return (
      <Card padding="lg" className="flex items-center justify-center gap-3 py-12 text-muted-foreground">
        <Spinner size="md" />
        <span className="text-sm">Loading...</span>
      </Card>
    );
  }

  if (error) {
    const message = error instanceof Error ? error.message : String(error);
    return (
      <Card variant="outline-danger" padding="md" className="flex flex-col gap-3">
        <p className="text-sm font-semibold text-destructive">Something went wrong</p>
        <p className="text-sm text-foreground">{message}</p>
        {onRetry ? (
          <div>
            <Button variant="secondary" size="sm" onClick={onRetry}>
              Retry
            </Button>
          </div>
        ) : null}
      </Card>
    );
  }

  if (isEmpty) {
    return (
      <Card padding="lg" className="flex flex-col items-center justify-center gap-2.5 py-12 text-center">
        <p className="text-base font-semibold text-foreground">{emptyTitle}</p>
        {emptyDescription ? (
          <p className="max-w-md text-sm text-muted-foreground">{emptyDescription}</p>
        ) : null}
        {emptyAction ? <div className="pt-2">{emptyAction}</div> : null}
      </Card>
    );
  }

  return <>{children}</>;
}

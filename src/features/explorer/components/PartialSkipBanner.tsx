import { Card } from '@/components/ui';

export interface PartialSkipBannerProps {
  skippedCount: number;
  skippedFiles?: string[];
}

/**
 * Outline-only warning banner for partially skipped Markdown files (>1 MB or unreadable).
 * @example
 * <PartialSkipBanner skippedCount={2} skippedFiles={['docs/big.md (>1 MB)']} />
 */
export function PartialSkipBanner({ skippedCount, skippedFiles = [] }: PartialSkipBannerProps) {
  if (skippedCount <= 0) return null;
  return (
    <Card variant="outline-warning" padding="sm" className="flex flex-col gap-1">
      <p className="text-sm font-semibold text-foreground">
        Scan completed with {skippedCount} skipped Markdown {skippedCount === 1 ? 'file' : 'files'}
      </p>
      <p className="text-xs text-foreground">
        Files exceeding the 1 MB limit or lacking read permissions were skipped while other files indexed cleanly.
        {skippedFiles.length > 0 ? (
          <span className="ml-1 font-mono text-muted-foreground">({skippedFiles.slice(0, 3).join(', ')})</span>
        ) : null}
      </p>
    </Card>
  );
}

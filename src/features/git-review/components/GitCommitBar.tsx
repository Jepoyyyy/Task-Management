import { useState, type FormEvent } from 'react';
import { Button, Card, Checkbox, Input } from '@/components/ui';

export interface GitCommitBarProps {
  selectedFileCount: number;
  selectedTaskLabels: string[];
  isSubmitting: boolean;
  error: string | null;
  lastCommitHash: string | null;
  onCommit: (message: string, markDone: boolean) => Promise<boolean>;
}

/**
 * Sticky isolated selective commit bar with crisp black border and default-unchecked Done opt-in (D-015).
 * @example
 * <GitCommitBar selectedFileCount={3} selectedTaskLabels={['T-04']} isSubmitting={false} error={null} lastCommitHash={null} onCommit={commit} />
 */
export function GitCommitBar({
  selectedFileCount,
  selectedTaskLabels,
  isSubmitting,
  error,
  lastCommitHash,
  onCommit,
}: GitCommitBarProps) {
  const [message, setMessage] = useState('');
  const [markDone, setMarkDone] = useState(false);

  const canCommit = selectedFileCount > 0 && message.trim().length > 0 && !isSubmitting;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canCommit) return;
    const ok = await onCommit(message.trim(), markDone);
    if (ok) {
      setMessage('');
      setMarkDone(false);
    }
  };

  return (
    <Card variant="git" padding="md" className="sticky bottom-4 shadow-card">
      <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold text-primary">
            Selected for Commit: {selectedFileCount} {selectedFileCount === 1 ? 'file' : 'files'}
            {selectedTaskLabels.length > 0 ? ` across ${selectedTaskLabels.join(', ')}` : ''}
          </span>
          <span className="text-muted-foreground">
            Isolated Commit · Unrelated pre-staged files untouched
          </span>
        </div>

        <div className="flex flex-wrap gap-2.5 sm:flex-nowrap">
          <Input
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write commit message (e.g., feat(scanner): implement lazy read-only scanner)"
            mono
            disabled={isSubmitting}
          />
          <Button
            type="submit"
            variant="primary"
            isLoading={isSubmitting}
            disabled={!canCommit}
            className="shrink-0"
          >
            Commit Selected ({selectedFileCount})
          </Button>
        </div>

        {selectedTaskLabels.length > 0 ? (
          <Checkbox
            checked={markDone}
            onChange={(e) => setMarkDone(e.target.checked)}
            disabled={isSubmitting}
            label={`Mark selected tasks (${selectedTaskLabels.join(', ')}) as Done after commit succeeds`}
          />
        ) : null}

        {error ? (
          <p role="alert" className="font-mono text-xs text-destructive whitespace-pre-wrap">
            {error}
          </p>
        ) : null}

        {lastCommitHash ? (
          <p className="text-xs font-semibold text-success">
            Committed cleanly at <span className="font-mono">{lastCommitHash}</span>.
          </p>
        ) : null}
      </form>
    </Card>
  );
}

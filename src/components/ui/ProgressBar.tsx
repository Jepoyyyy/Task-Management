export interface ProgressBarProps {
  percent: number;
  tone?: 'primary' | 'success';
  className?: string;
}

/**
 * Horizontal progress track for Milestone completion indicators.
 * @example
 * <ProgressBar percent={67} tone="primary" />
 */
export function ProgressBar({ percent, tone, className = '' }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const resolvedTone = tone ?? (clamped === 100 ? 'success' : 'primary');

  return (
    <div
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      className={['h-2 w-full overflow-hidden rounded-pill bg-sidebar', className].join(' ')}
    >
      <div
        className={[
          'h-full rounded-pill transition-all duration-200',
          resolvedTone === 'success' ? 'bg-success' : 'bg-primary',
        ].join(' ')}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
}

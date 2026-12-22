import type { ReactNode } from 'react';

export type StatusTone = 'neutral' | 'foreground' | 'primary' | 'info' | 'success' | 'warning' | 'danger';
export type StatusSurface = 'plain' | 'pill';

export interface StatusBadgeProps {
  tone?: StatusTone;
  surface?: StatusSurface;
  label: ReactNode;
  icon?: ReactNode;
  className?: string;
}

const PLAIN_TONES: Record<StatusTone, string> = {
  neutral: 'text-muted-foreground',
  foreground: 'text-foreground',
  primary: 'text-primary',
  info: 'text-info',
  success: 'text-success',
  warning: 'text-warning',
  danger: 'text-destructive',
};

const PILL_TONES: Record<StatusTone, string> = {
  neutral: 'bg-sidebar text-muted-foreground',
  foreground: 'bg-foreground text-card',
  primary: 'bg-primary text-primary-foreground',
  info: 'bg-info-subtle text-info',
  success: 'bg-success-subtle text-success',
  warning: 'bg-warning-subtle text-warning',
  danger: 'bg-destructive-subtle text-destructive',
};

/**
 * Semantic status indicator defaulting to TaskSelf's minimalist plain colored text (no rounded pill clutter).
 * Use surface="pill" only for highlighted indicators such as an active workflow stage number.
 * @example
 * <StatusBadge tone="success" label="Completed" />
 */
export function StatusBadge({
  tone = 'neutral',
  surface = 'plain',
  label,
  icon,
  className = '',
}: StatusBadgeProps) {
  return (
    <span
      className={[
        'inline-flex items-center gap-1 text-xs font-semibold font-sans',
        surface === 'pill' ? `rounded-pill px-2.5 py-0.5 ${PILL_TONES[tone]}` : PLAIN_TONES[tone],
        className,
      ].join(' ')}
    >
      {icon}
      <span>{label}</span>
    </span>
  );
}

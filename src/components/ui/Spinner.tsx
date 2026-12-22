export interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  sm: 'h-3.5 w-3.5 border-2',
  md: 'h-5 w-5 border-2',
  lg: 'h-7 w-7 border-2',
};

/**
 * Lightweight inline loading spinner using semantic border tokens.
 * @example
 * <Spinner size="md" />
 */
export function Spinner({ size = 'md', className = '' }: SpinnerProps) {
  return (
    <span
      role="status"
      aria-label="Loading"
      className={[
        'inline-block animate-spin rounded-pill border-current border-t-transparent',
        SIZE_MAP[size],
        className,
      ].join(' ')}
    />
  );
}

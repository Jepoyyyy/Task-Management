import type { InputHTMLAttributes } from 'react';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
  mono?: boolean;
}

/**
 * Styled text input using Warm Minimalist semantic tokens.
 * @example
 * <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Task title" />
 */
export function Input({
  invalid = false,
  mono = false,
  className = '',
  ...rest
}: InputProps) {
  return (
    <input
      aria-invalid={invalid || undefined}
      className={[
        'w-full rounded-control bg-card px-3 py-2 text-sm text-foreground placeholder:text-subtle-foreground',
        'border transition-colors focus:outline-none focus:ring-2 focus:ring-ring',
        'disabled:bg-muted disabled:opacity-50 disabled:cursor-not-allowed',
        invalid ? 'border-destructive focus:ring-destructive' : 'border-input',
        mono ? 'font-mono text-xs' : 'font-sans',
        className,
      ].join(' ')}
      {...rest}
    />
  );
}

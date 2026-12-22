import type { TextareaHTMLAttributes } from 'react';

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
  mono?: boolean;
}

/**
 * Multi-line text area styled with semantic design tokens.
 * @example
 * <Textarea rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Details..." />
 */
export function Textarea({
  invalid = false,
  mono = false,
  className = '',
  ...rest
}: TextareaProps) {
  return (
    <textarea
      aria-invalid={invalid || undefined}
      className={[
        'w-full rounded-control bg-card px-3 py-2 text-sm text-foreground placeholder:text-subtle-foreground',
        'border transition-colors focus:outline-none focus:ring-2 focus:ring-ring',
        'disabled:bg-muted disabled:opacity-50 disabled:cursor-not-allowed',
        invalid ? 'border-destructive' : 'border-input',
        mono ? 'font-mono text-xs' : 'font-sans',
        className,
      ].join(' ')}
      {...rest}
    />
  );
}

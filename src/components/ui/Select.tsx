import type { SelectHTMLAttributes } from 'react';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  options: SelectOption[];
  invalid?: boolean;
}

/**
 * Accessible select control styled with semantic design tokens.
 * @example
 * <Select value={priority} onChange={(e) => setPriority(e.target.value)} options={[{ value: 'high', label: 'High' }]} />
 */
export function Select({
  options,
  invalid = false,
  className = '',
  ...rest
}: SelectProps) {
  return (
    <select
      aria-invalid={invalid || undefined}
      className={[
        'rounded-control bg-card px-3 py-2 text-sm text-foreground font-sans',
        'border transition-colors focus:outline-none focus:ring-2 focus:ring-ring',
        'disabled:bg-muted disabled:opacity-50 disabled:cursor-not-allowed',
        invalid ? 'border-destructive' : 'border-input',
        className,
      ].join(' ')}
      {...rest}
    >
      {options.map((opt) => (
        <option key={opt.value} value={opt.value}>
          {opt.label}
        </option>
      ))}
    </select>
  );
}

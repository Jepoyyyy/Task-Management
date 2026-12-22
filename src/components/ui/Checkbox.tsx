import type { InputHTMLAttributes, ReactNode } from 'react';

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: ReactNode;
}

/**
 * Styled checkbox control with optional inline label.
 * @example
 * <Checkbox checked={markDone} onChange={(e) => setMarkDone(e.target.checked)} label="Mark selected tasks Done" />
 */
export function Checkbox({ label, className = '', id, ...rest }: CheckboxProps) {
  return (
    <label
      htmlFor={id}
      className={['inline-flex items-center gap-2 text-sm text-foreground cursor-pointer select-none', className].join(' ')}
    >
      <input
        id={id}
        type="checkbox"
        className="h-4 w-4 rounded-sm border-input accent-primary focus:ring-2 focus:ring-ring disabled:opacity-50"
        {...rest}
      />
      {label ? <span>{label}</span> : null}
    </label>
  );
}

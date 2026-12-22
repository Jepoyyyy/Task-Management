import type { ReactNode } from 'react';

export interface FormFieldProps {
  label?: ReactNode;
  htmlFor?: string;
  required?: boolean;
  error?: ReactNode;
  hint?: ReactNode;
  children: ReactNode;
  className?: string;
}

/**
 * Accessible form field wrapper providing consistent label, required marker, hint, and error display.
 * @example
 * <FormField label="Target Path" required error={errors.target_path}>
 *   <Input value={path} onChange={...} invalid={!!errors.target_path} mono />
 * </FormField>
 */
export function FormField({
  label,
  htmlFor,
  required = false,
  error,
  hint,
  children,
  className = '',
}: FormFieldProps) {
  return (
    <div className={['flex flex-col gap-1.5', className].join(' ')}>
      {label ? (
        <label htmlFor={htmlFor} className="text-xs font-semibold text-muted-foreground">
          {label}
          {required ? <span className="ml-0.5 text-destructive">*</span> : null}
        </label>
      ) : null}
      {children}
      {error ? (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-subtle-foreground">{hint}</p>
      ) : null}
    </div>
  );
}

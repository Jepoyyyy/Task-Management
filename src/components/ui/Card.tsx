import type { HTMLAttributes } from 'react';

export type CardVariant = 'default' | 'subtle' | 'git' | 'outline-danger' | 'outline-warning';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
  padding?: 'none' | 'sm' | 'md' | 'lg';
}

const VARIANT_CLASSES: Record<CardVariant, string> = {
  default: 'bg-card border border-border',
  subtle: 'bg-sidebar border border-border',
  git: 'bg-card border border-gitBorder',
  'outline-danger': 'bg-transparent border border-destructive',
  'outline-warning': 'bg-transparent border border-warning',
};

const PADDING_CLASSES = {
  none: 'p-0',
  sm: 'p-3.5',
  md: 'p-5',
  lg: 'p-6',
};

/**
 * Warm Minimalist card surface supporting standard, Git Review black-border, and outline-only edge-state variants.
 * @example
 * <Card variant="default" padding="md">Card body</Card>
 */
export function Card({
  variant = 'default',
  padding = 'md',
  className = '',
  children,
  ...rest
}: CardProps) {
  return (
    <div
      className={['rounded-card', VARIANT_CLASSES[variant], PADDING_CLASSES[padding], className].join(' ')}
      {...rest}
    >
      {children}
    </div>
  );
}

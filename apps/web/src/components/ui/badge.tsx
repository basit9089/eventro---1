import type { HTMLAttributes } from 'react';

import { cn } from '@/lib/cn';

type Variant = 'default' | 'muted' | 'primary' | 'success' | 'danger';

const VARIANT: Record<Variant, string> = {
  default: 'bg-muted text-foreground',
  muted: 'bg-muted text-muted-foreground',
  primary: 'bg-primary text-primary-foreground',
  success: 'bg-success text-success-foreground',
  danger: 'bg-danger text-danger-foreground',
};

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  variant?: Variant;
}

/**
 * Small inline label. Used for categories, tags, statuses (DRAFT,
 * PUBLISHED), and prices later. Renders a `<span>` because a badge is
 * never interactive; if a clickable chip is needed, that is a
 * different component with a button or anchor.
 */
export function Badge({ variant = 'default', className, ...rest }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium',
        VARIANT[variant],
        className,
      )}
      {...rest}
    />
  );
}

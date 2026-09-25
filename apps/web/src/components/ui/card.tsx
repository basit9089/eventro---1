import type { HTMLAttributes } from 'react';

import { cn } from '@/lib/cn';

/**
 * Surface container with a border and a rounded corner.
 *
 * Deliberately has no built-in padding. A card that is sometimes a
 * plain container and sometimes a padded info panel needs the caller
 * to choose; forcing one default would produce overrides at every
 * call site. Compose with padding utilities:
 *
 *   <Card className="p-6">...</Card>
 */
export function Card({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'bg-surface text-surface-foreground rounded-lg border border-border',
        className,
      )}
      {...rest}
    />
  );
}

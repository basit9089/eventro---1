import type { HTMLAttributes } from 'react';

import { cn } from '@/lib/cn';

/**
 * Centred content wrapper with consistent horizontal padding.
 *
 * Every page should put its content inside a Container. The max
 * width (6xl = 72rem) is the standard reading width for a consumer
 * app; wider than that and lines get too long.
 */
export function Container({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div className={cn('mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8', className)} {...rest} />
  );
}

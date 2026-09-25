import type { HTMLAttributes } from 'react';

import { cn } from '@/lib/cn';

type Direction = 'row' | 'col';
type Gap = 'sm' | 'md' | 'lg';

const GAP: Record<Gap, string> = {
  sm: 'gap-2',
  md: 'gap-4',
  lg: 'gap-8',
};

export interface StackProps extends HTMLAttributes<HTMLDivElement> {
  /** Layout axis. Defaults to 'col' (vertical). */
  direction?: Direction;
  /** Spacing between children. Defaults to 'md' (1rem). */
  gap?: Gap;
}

/**
 * Flex layout with a consistent gap. A thin wrapper over
 * `flex flex-col gap-*` that exists only so every page uses the
 * same three gap sizes. Anything more expressive should use raw
 * Tailwind classes instead of extending this component.
 *
 * In row mode children are vertically centred, which is what almost
 * every horizontal arrangement wants (a label next to a button, a
 * badge next to a title). Override with `items-start` via className
 * when you need something else.
 */
export function Stack({ direction = 'col', gap = 'md', className, ...rest }: StackProps) {
  return (
    <div
      className={cn(
        'flex',
        direction === 'row' ? 'flex-row items-center' : 'flex-col',
        GAP[gap],
        className,
      )}
      {...rest}
    />
  );
}

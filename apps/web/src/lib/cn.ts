import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Combine conditional class names and resolve Tailwind conflicts.
 *
 * `clsx` handles conditionals: cn('p-4', isActive && 'bg-primary').
 * `twMerge` resolves conflicts so a later class wins:
 * cn('p-4', 'p-6') === 'p-6'.
 *
 * The combination is what makes `className` passthrough on a
 * component behave the way callers expect. Without twMerge, passing
 * `className="p-6"` to a Button that already has `p-4` would leave
 * both in the class list, and Tailwind's output order would decide
 * which one applied - fragile and surprising.
 */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

import { forwardRef, type InputHTMLAttributes } from 'react';

import { cn } from '@/lib/cn';

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  /**
   * Show the error styling (red border, red focus ring). Does not
   * render a message; the caller renders that next to the input.
   * Phase 32 will wire this to form validation.
   */
  invalid?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, invalid = false, type = 'text', ...rest }, ref) => (
    <input
      ref={ref}
      type={type}
      // Announces the invalid state to assistive tech. The visual
      // styling below is only half of the story.
      aria-invalid={invalid || undefined}
      className={cn(
        'bg-surface text-surface-foreground placeholder:text-muted-foreground',
        'flex h-10 w-full rounded-md border px-3 py-2 text-sm',
        'transition-colors',
        'focus:outline-none focus:ring-2',
        'disabled:cursor-not-allowed disabled:opacity-50',
        invalid
          ? 'border-danger focus:border-danger focus:ring-danger'
          : 'border-border focus:border-primary focus:ring-primary',
        className,
      )}
      {...rest}
    />
  ),
);
Input.displayName = 'Input';

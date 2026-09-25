'use client';

import { useState } from 'react';

import { cn } from '@/lib/cn';

export interface CoverImageProps {
  /** Cover image URL, or null if the event has none. */
  src: string | null;
  /**
   * Used to derive the fallback letter and the fallback background
   * tint. Two events with the same title get the same fallback,
   * which is correct — the fallback is a visual identity, not a
   * random decoration.
   */
  title: string;
  className?: string;
}

/**
 * Background tint options for the fallback.
 *
 * Three intensities of the brand colour, all derived from the
 * `--color-primary` token so they swap correctly in dark mode.
 * The alternative — a palette of unrelated colours — reads as
 * arbitrary; three intensities of one hue read as a system.
 */
const TINTS = ['bg-primary/5', 'bg-primary/10', 'bg-primary/15'] as const;

/**
 * A deterministic index into TINTS, derived from the title.
 *
 * Simple character-sum hash. The exact distribution does not
 * matter; what matters is that the same title always produces the
 * same tint, so a grid does not flicker between renders and a
 * given event looks the same everywhere it appears.
 */
function tintIndexFor(title: string): number {
  let sum = 0;
  for (let i = 0; i < title.length; i++) {
    sum = (sum + title.charCodeAt(i)) % 1000;
  }
  return sum % TINTS.length;
}

/**
 * Cover image with a graceful fallback.
 *
 * Handles four cases:
 *   1. A valid image URL that loads   -> the image.
 *   2. A valid image URL that 404s    -> the fallback (via onError).
 *   3. A null URL                     -> the fallback.
 *   4. A slow-loading image           -> the fallback area shows
 *      through while the image loads, because the container has a
 *      background. No layout shift.
 *
 * The 16:9 aspect ratio is enforced by the container, so a card's
 * height does not change when the image loads or when it is missing.
 */
export function CoverImage({ src, title, className }: CoverImageProps) {
  const [errored, setErrored] = useState(false);

  const showFallback = !src || errored;
  const tint = TINTS[tintIndexFor(title)];
  const letter = title.charAt(0).toUpperCase() || '?';

  return (
    <div className={cn('aspect-[16/9] overflow-hidden', tint, className)}>
      {showFallback ? (
        <div className="grid h-full w-full place-items-center">
          <span className="text-primary/40 text-5xl font-semibold" aria-hidden="true">
            {letter}
          </span>
        </div>
      ) : (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setErrored(true)}
          className="h-full w-full object-cover"
        />
      )}
    </div>
  );
}

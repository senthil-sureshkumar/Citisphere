'use client';

import { useEffect, useState } from 'react';

const DURATION_MS = 380;
const START_FRACTION = 0.85;

/**
 * Shows a whole number settling into its real value. The real value is always in the document for assistive
 * technology and tests (`children` is the final number); the animated figure is decoration, starts close to the
 * final value, and is skipped entirely when the user prefers reduced motion.
 */
export function CountUp({ value, testId }: { value: number; testId?: string }) {
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || value < 10) {
      setShown(value);
      return;
    }
    const from = Math.round(value * START_FRACTION);
    const started = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - started) / DURATION_MS);
      setShown(Math.round(from + (value - from) * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    setShown(from);
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value]);
  const format = (number: number) => number.toLocaleString('en-GB');
  return (
    <>
      <span className="cl-sr-only" data-testid={testId}>
        {format(value)}
      </span>
      <span aria-hidden="true">{format(shown)}</span>
    </>
  );
}

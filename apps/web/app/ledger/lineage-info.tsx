'use client';

import { useEffect, useId, useRef, useState } from 'react';

/**
 * "Where does this number come from?" popover. Shows only what the caller got from the API (source, as-of date,
 * method); it never fills a gap itself.
 */
export function LineageInfo({
  label = 'How this is calculated',
  source,
  asOf,
  method,
}: {
  label?: string;
  source: string;
  asOf?: string;
  method?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const root = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    const onDown = (e: MouseEvent) => {
      if (root.current && !root.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [open]);

  return (
    <span className="cl-lineage" ref={root}>
      <button
        type="button"
        className="cl-lineage-trigger"
        aria-expanded={open}
        aria-controls={id}
        aria-label={label}
        onClick={() => setOpen((v) => !v)}
      >
        <span aria-hidden="true">i</span>
      </button>
      {open ? (
        <span className="cl-lineage-pop" id={id} role="region" aria-label={label}>
          <strong>{label}</strong>
          <span>Source: {source}</span>
          {asOf ? <span>As of: {asOf}</span> : null}
          {method ? <span>{method}</span> : null}
        </span>
      ) : null}
    </span>
  );
}

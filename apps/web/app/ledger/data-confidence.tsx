export type ConfidenceState = 'verified' | 'incomplete' | 'stale' | 'unavailable';

const labels: Record<ConfidenceState, string> = {
  verified: 'Verified',
  incomplete: 'Incomplete',
  stale: 'Stale',
  unavailable: 'Unavailable',
};

const glyphs: Record<ConfidenceState, string> = {
  verified: '✓',
  incomplete: '◐',
  stale: '◷',
  unavailable: '–',
};

/**
 * How far a figure can be trusted. Callers set the state only from something the API reported (a coverage flag,
 * an as-of date, or the absence of a value); this component never decides the state itself.
 */
export function DataConfidence({ state, detail }: { state: ConfidenceState; detail?: string }) {
  return (
    <span className="cl-confidence" data-state={state}>
      <span aria-hidden="true">{glyphs[state]}</span>
      {labels[state]}
      {detail ? <span className="cl-sr-only">: {detail}</span> : null}
      {detail ? <span aria-hidden="true"> · {detail}</span> : null}
    </span>
  );
}

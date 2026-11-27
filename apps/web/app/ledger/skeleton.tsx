/** Placeholder while a panel loads. Decorative: the surrounding panel carries the accessible loading state. */
export function Skeleton({ lines = 3, height }: { lines?: number; height?: number }) {
  return (
    <div className="cl-skeleton" aria-hidden="true">
      {Array.from({ length: lines }, (_, i) => (
        <span key={i} className="cl-skeleton-line" style={height ? { height } : undefined} />
      ))}
    </div>
  );
}

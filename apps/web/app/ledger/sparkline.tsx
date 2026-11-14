'use client';

import { useState, type PointerEvent } from 'react';

export type SparklinePoint = { label: string; value: number };

type SparklineProps = {
  points: SparklinePoint[];
  /** Spoken description, for example "Headcount from 14 on 1 Jul to 16 on 12 Nov". */
  label: string;
  /** What one unit of the value is, for the tooltip ("people"). */
  unit: string;
  width?: number;
  height?: number;
};

/**
 * A line through real, ordered values, drawn once when it appears. It draws nothing for fewer than two points: one
 * point is not a trend. Pointing at the line shows the recorded value for the nearest date; the same facts are in the
 * text around the chart, so the tooltip is an extra, not the only way to read it.
 */
export function Sparkline({ points, label, unit, width = 320, height = 72 }: SparklineProps) {
  const [active, setActive] = useState<number | null>(null);
  if (points.length < 2) return null;
  const values = points.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const pad = 6;
  const span = max - min || 1;
  const coordinates = points.map((point, index) => {
    const x = pad + (index / (points.length - 1)) * (width - pad * 2);
    // A flat series sits in the middle instead of being stretched to look like movement.
    const y = max === min ? height / 2 : height - pad - ((point.value - min) / span) * (height - pad * 2);
    return [x, y] as const;
  });
  const line = coordinates.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const [lastX] = coordinates[coordinates.length - 1]!;
  const area = `${pad},${height} ${line} ${lastX.toFixed(1)},${height}`;
  const shown = active ?? points.length - 1;
  const [shownX, shownY] = coordinates[shown]!;

  const track = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (event.clientX - box.left) / box.width));
    setActive(Math.round(ratio * (points.length - 1)));
  };

  return (
    <div className="cl-spark">
      <svg
        className="cl-sparkline"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={label}
        onPointerMove={track}
        onPointerLeave={() => setActive(null)}
      >
        {max === min ? null : <polygon className="area" points={area} />}
        <polyline className="line" points={line} pathLength={1} />
        <circle className={active === null ? 'end' : 'cursor'} cx={shownX} cy={shownY} r="4.5" />
      </svg>
      {active === null ? null : (
        <p className="cl-spark-tip" aria-hidden="true" style={{ left: `${(shownX / width) * 100}%` }}>
          <strong>{points[shown]!.value.toLocaleString('en-GB')}</strong> {unit} · {points[shown]!.label}
        </p>
      )}
    </div>
  );
}

import Link from 'next/link';
import type { ReactNode } from 'react';
import { CountUp } from './count-up';
import { DataConfidence } from './data-confidence';
import type { HeadcountHistory, Loaded, Responsibility } from './hr-overview-data';
import { Sparkline } from './sparkline';

const shortDate = (value: string) =>
  new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

function greeting(now: Date) {
  const hour = now.getHours();
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

type BriefingProps = {
  firstName: string | null;
  organizationName: string | null;
  summary: string;
  /** Replaces the default HR actions with the ones that suit the signed-in role. */
  actions?: ReactNode;
};

/** The briefing: who and when, and what needs attention (a sentence built from the real counts). */
export function OverviewBriefing({ firstName, organizationName, summary, actions }: BriefingProps) {
  const now = new Date();
  const today = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <section className="cl-briefing" aria-labelledby="briefing-title">
      <p className="cl-briefing-context">
        {organizationName ? `${organizationName} · ` : ''}
        {today}
      </p>
      <h1 id="briefing-title" className="cl-briefing-title">
        {greeting(now)}
        {firstName ? `, ${firstName}` : ''}.
      </h1>
      <p className="cl-briefing-summary">{summary}</p>
      <div className="cl-briefing-actions">
        {actions ?? (
          <>
            <a className="cl-button" href="#queue-title">
              Review what needs you
            </a>
            <Link className="cl-button is-secondary" href="/app/decisions">
              Open workforce plans
            </Link>
          </>
        )}
      </div>
    </section>
  );
}

/** Headcount over time, drawn only from recorded history, with how complete that history is. */
function HeadcountTrend({ history }: { history: Loaded<HeadcountHistory> }) {
  if (history.status === 'failed') return <DataConfidence state="unavailable" detail="history could not be loaded" />;
  const { points, range } = history.value;
  if (points.length === 0) return <DataConfidence state="unavailable" detail="no workforce history recorded" />;
  const first = points[0]!;
  const last = points[points.length - 1]!;
  const change = last.headcount - first.headcount;
  return (
    <>
      <Sparkline
        points={points.map((point) => ({ label: shortDate(point.date), value: point.headcount }))}
        unit="people"
        label={`Headcount from ${first.headcount} on ${shortDate(first.date)} to ${last.headcount} on ${shortDate(last.date)}`}
      />
      <p className="cl-headcount-trend">
        {points.length > 1
          ? change === 0
            ? `No change since ${shortDate(first.date)}`
            : `${change > 0 ? '+' : ''}${change} since ${shortDate(first.date)}`
          : `One recorded point, ${shortDate(first.date)}`}
      </p>
      {range.complete ? (
        <DataConfidence
          state="verified"
          detail={range.coverageFrom ? `history complete from ${shortDate(range.coverageFrom)}` : 'history complete'}
        />
      ) : (
        <DataConfidence
          state="incomplete"
          detail={range.coverageFrom ? `history recorded from ${shortDate(range.coverageFrom)}` : 'history is partial'}
        />
      )}
    </>
  );
}

/** The size of the workforce today, and its recorded movement. The one big number on the page. */
export function HeadcountCard({
  responsibility,
  history,
}: {
  responsibility: Responsibility;
  history: Loaded<HeadcountHistory>;
}) {
  return (
    <section className="cl-headcount" aria-labelledby="headcount-title">
      <h2 id="headcount-title">People in your organization</h2>
      <p className="cl-headcount-number">
        <CountUp value={responsibility.people} testId="hero-headcount" />
      </p>
      <HeadcountTrend history={history} />
    </section>
  );
}

export type MetricTile = {
  key: string;
  label: string;
  note: string;
  accent: 'peach' | 'rose' | 'butter' | 'mauve';
  /** A number, text such as "Not started", or null/undefined when the figure is missing. */
  value: number | string | null | undefined;
};

const workforceTiles = (responsibility: Responsibility): MetricTile[] => [
  {
    key: 'openRoles',
    label: 'Open roles',
    note: 'Approved recruitment demand',
    accent: 'peach',
    value: responsibility.openRoles,
  },
  {
    key: 'applications',
    label: 'Applications',
    note: 'In the hiring pipeline',
    accent: 'rose',
    value: responsibility.applications,
  },
  { key: 'offers', label: 'Offers out', note: 'Awaiting acceptance', accent: 'butter', value: responsibility.offers },
  {
    key: 'openReviews',
    label: 'Open reviews',
    note: 'Current review cycle',
    accent: 'mauve',
    value: responsibility.openReviews,
  },
];

/** Workforce counts the dashboard summary reports. A figure that is missing would say so, never read as zero. */
export function MetricStrip({ responsibility }: { responsibility: Responsibility }) {
  return <MetricTiles label="Workforce counts" tiles={workforceTiles(responsibility)} />;
}

/** A row of figures. Each tile shows its value, or says it is not available: never a made-up zero. */
export function MetricTiles({ label, tiles }: { label: string; tiles: MetricTile[] }) {
  return (
    <dl className="cl-metrics" aria-label={label}>
      {tiles.map((tile) => {
        const value = tile.value;
        return (
          <div key={tile.key} className="cl-metric-tile" data-accent={tile.accent}>
            <dt>{tile.label}</dt>
            <dd>
              {typeof value === 'number' || typeof value === 'string' ? (
                <span className="cl-metric-value">
                  {typeof value === 'number' ? value.toLocaleString('en-GB') : value}
                </span>
              ) : (
                <>
                  <span className="cl-metric-value is-missing">Not available</span>
                  <DataConfidence state="unavailable" />
                </>
              )}
              <span className="cl-metric-note">{tile.note}</span>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

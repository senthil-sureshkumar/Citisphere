import Link from 'next/link';
import type { Insight, Loaded, Severity } from './hr-overview-data';
import { EmptyPanel, ErrorPanel } from './states';

const typeLabels: Record<string, string> = {
  HEADCOUNT_DECLINE: 'Headcount decline',
  INCREASING_EXITS: 'Increasing exits',
  HIGH_LEAVE_ACTIVITY: 'High leave activity',
  DECLINING_ENGAGEMENT: 'Declining engagement',
  LOW_REVIEW_COMPLETION: 'Low review completion',
  HIRING_GAP: 'Hiring pipeline gap',
};

const severityTone: Record<Severity, string> = { HIGH: 'is-bad', MEDIUM: 'is-warn', LOW: 'is-info' };
const severityRank: Record<Severity, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };
const SHOWN = 3;
const KEY_FIGURES = 3;

const words = (value: string) =>
  value
    .replaceAll(/([A-Z])/g, ' $1')
    .replaceAll('_', ' ')
    .trim()
    .toLowerCase();

const day = (value: string) =>
  new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

function sources(references: Insight['evidence']['references']) {
  const counts = new Map<string, number>();
  references.forEach((reference) => counts.set(reference.type, (counts.get(reference.type) ?? 0) + 1));
  return Array.from(counts, ([type, count]) => `${count} ${words(type)} record${count === 1 ? '' : 's'}`).join(', ');
}

/** One workforce condition the system detected: what it found, the figures it rests on, and the rule behind it. */
export function WorkforceSignal({ insight }: { insight: Insight }) {
  const figures = Object.entries(insight.evidence.metrics);
  return (
    <article className={`cl-signal severity-${insight.severity.toLowerCase()}`} data-testid="workforce-signal">
      <div className="cl-signal-head">
        <h3>{typeLabels[insight.type] ?? words(insight.type)}</h3>
        <span className={`cl-badge ${severityTone[insight.severity]}`}>{insight.severity.toLowerCase()} severity</span>
      </div>
      <p className="cl-signal-explanation">{insight.explanation}</p>
      {figures.length > 0 ? (
        <ul className="cl-signal-figures" aria-label="Key figures">
          {figures.slice(0, KEY_FIGURES).map(([label, value]) => (
            <li key={label}>
              <strong>{String(value)}</strong>
              <span>{words(label)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <details>
        <summary>Evidence, rule and source</summary>
        <dl>
          <dt>Period</dt>
          <dd>
            {insight.evidence.window.from} to {insight.evidence.window.to}
          </dd>
          <dt>Rule</dt>
          <dd>{insight.evidence.rule}</dd>
          <dt>Sources</dt>
          <dd>{sources(insight.evidence.references) || 'No individual records needed'}</dd>
        </dl>
      </details>
      <p className="cl-signal-detected">Detected {day(insight.detectedAt)}</p>
    </article>
  );
}

export function WorkforceSignals({
  insights,
  onRetry,
  insightsHref = '/app/insights',
}: {
  insights: Loaded<Insight[]>;
  onRetry: () => void;
  /** Where "see all" goes. */
  insightsHref?: string;
}) {
  const open =
    insights.status === 'ready'
      ? insights.value
          .filter((insight) => insight.status === 'OPEN')
          .sort((a, b) => severityRank[a.severity] - severityRank[b.severity])
      : [];
  return (
    <section className="cl-intelligence-panel" aria-labelledby="signals-title">
      <header>
        <h2 id="signals-title">Workforce signals</h2>
        <p>Conditions the system found, with the evidence behind them.</p>
      </header>
      <div>
        {insights.status === 'failed' ? (
          <ErrorPanel embedded title="Signals could not be loaded" message={insights.message} onRetry={onRetry} />
        ) : open.length === 0 ? (
          <EmptyPanel title="No open signals">Nothing the system tracks needs attention right now.</EmptyPanel>
        ) : (
          <>
            {open.slice(0, SHOWN).map((insight) => (
              <WorkforceSignal key={insight.id} insight={insight} />
            ))}
            <p>
              <Link href={insightsHref}>
                {open.length > SHOWN ? `See all ${open.length} signals` : 'Open workforce intelligence'}
              </Link>
            </p>
          </>
        )}
      </div>
    </section>
  );
}

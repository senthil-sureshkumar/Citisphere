import type { CSSProperties } from 'react';
import { DataConfidence } from './data-confidence';
import {
  groupSummaries,
  threadPhases,
  type PhaseId,
  type StageId,
  type StageState,
  type ThreadStage,
} from './decision-thread-model';

const stateLabel: Record<StageState, string> = {
  completed: 'Completed',
  pending: 'Pending',
  blocked: 'Blocked',
  unavailable: 'Unavailable',
  unlinked: 'Unlinked',
};

const stateGlyph: Record<StageState, string> = {
  completed: '✓',
  pending: '○',
  blocked: '!',
  unavailable: '–',
  unlinked: '?',
};

// Completed is progress, not a success alert, so it uses the brand tint rather than the success colour.
const badgeTone: Record<StageState, string> = {
  completed: 'is-brand',
  pending: 'is-info',
  blocked: 'is-bad',
  unavailable: '',
  unlinked: 'is-insight',
};

const shortLabel: Record<StageId, string> = {
  evidence: 'Evidence',
  insight: 'Insight',
  scenario: 'Scenario',
  plan: 'Plan',
  approval: 'Approval',
  demand: 'Demand',
  opening: 'Opening',
  hire: 'Hire',
  outcome: 'Outcome',
};

const phaseTitle: Record<PhaseId, string> = {
  why: 'Why it was needed',
  decision: 'What was chosen, and who decided',
  execution: 'How it was carried out',
  result: 'Whether it worked',
};

const completedIn = (stages: ThreadStage[], ids: StageId[]) =>
  stages.filter((stage) => ids.includes(stage.id) && stage.state === 'completed').length;

/**
 * The whole journey at a glance: nine nodes in four phases, each joined to the next. A connector is solid only
 * when the stage before it is completed; everywhere else it is dashed, so the line never suggests progress that
 * the data does not show. The details below say the same thing in text, so this strip is hidden from assistive
 * technology.
 */
function JourneyTrack({ stages }: { stages: ThreadStage[] }) {
  const byId = new Map(stages.map((stage) => [stage.id, stage]));
  return (
    <div className="cl-journey" aria-hidden="true">
      {threadPhases.map((phase) => (
        <div key={phase.id} className="cl-journey-phase" data-phase={phase.id} style={{ flexGrow: phase.ids.length }}>
          <ol>
            {phase.ids.map((id) => {
              const stage = byId.get(id)!;
              return (
                <li key={id} className="cl-journey-node" data-state={stage.state}>
                  <span className="cl-journey-dot">{stateGlyph[stage.state]}</span>
                  <span className="cl-journey-name">{shortLabel[id]}</span>
                </li>
              );
            })}
          </ol>
          <p>
            <strong>{phase.label}</strong> {completedIn(stages, phase.ids)}/{phase.ids.length}
          </p>
        </div>
      ))}
    </div>
  );
}

/** Baseline, target and actual on one scale, from the three figures the API reports. */
function OutcomeGauge({ readout }: { readout: NonNullable<ThreadStage['readout']> }) {
  const value = (label: string) => Number(readout.find((entry) => entry.label === label)?.value);
  const [baseline, target, actual] = [value('Baseline'), value('Target'), value('Actual')];
  if ([baseline, target, actual].some(Number.isNaN)) return null;
  const scale = Math.max(baseline, target, actual) * 1.1 || 1;
  return (
    <div
      className="cl-gauge"
      role="img"
      aria-label={`Actual ${actual} against a target of ${target}, from a baseline of ${baseline}`}
    >
      <span className="cl-gauge-fill" style={{ width: `${(actual / scale) * 100}%` }} />
      <span className="cl-gauge-tick" style={{ left: `${(target / scale) * 100}%` }} />
    </div>
  );
}

function Stage({ stage, order }: { stage: ThreadStage; order: number }) {
  return (
    <li
      className="cl-stage"
      data-testid={`stage-${stage.id}`}
      data-state={stage.state}
      data-attention={stage.attention ? 'true' : undefined}
      style={{ '--order': order } as CSSProperties}
    >
      <span className="cl-marker" aria-hidden="true">
        {stateGlyph[stage.state]}
      </span>
      <div>
        <div className="cl-stage-head">
          <h4>{stage.label}</h4>
          <span className={`cl-badge ${stage.attention ? 'is-warn' : badgeTone[stage.state]}`}>
            {stateLabel[stage.state]}
          </span>
        </div>
        <p>{stage.summary}</p>
        {stage.readout ? (
          <dl className="cl-readout">
            {stage.readout.map((entry) => (
              <div key={entry.label}>
                <dt>{entry.label}</dt>
                <dd>{entry.value}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        {stage.id === 'outcome' && stage.readout ? <OutcomeGauge readout={stage.readout} /> : null}
        {stage.note ? <p className="cl-note">{stage.note}</p> : null}
        {stage.confidence ? <DataConfidence state={stage.confidence.state} detail={stage.confidence.detail} /> : null}
      </div>
    </li>
  );
}

/** The nine stages of one workforce decision, from evidence to measured outcome, in four phases. */
export function DecisionThread({ stages }: { stages: ThreadStage[] }) {
  return (
    <section className="cl-thread-panel" aria-labelledby="thread-title">
      <header className="cl-thread-header">
        <h2 id="thread-title">Decision thread</h2>
        <p>From the evidence behind this plan to what it achieved.</p>
        <JourneyTrack stages={stages} />
        <ul className="cl-thread-strip" aria-label="Summary">
          {groupSummaries(stages).map((group) => (
            <li key={group.label}>
              <strong>{group.label}</strong>
              {group.text}
            </li>
          ))}
        </ul>
      </header>
      <div className="cl-thread-body">
        {threadPhases.map((phase) => (
          <section key={phase.id} className="cl-phase" data-phase={phase.id} aria-labelledby={`phase-${phase.id}`}>
            <h3 id={`phase-${phase.id}`}>
              <span>{phase.label}</span>
              <small>{phaseTitle[phase.id]}</small>
            </h3>
            <ol className="cl-thread">
              {stages
                .filter((stage) => phase.ids.includes(stage.id))
                .map((stage) => (
                  <Stage key={stage.id} stage={stage} order={stages.indexOf(stage)} />
                ))}
            </ol>
          </section>
        ))}
      </div>
    </section>
  );
}

'use client';

import { useState } from 'react';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { AppButton, Drawer, FeedbackSurface, StatusBadge } from '../../ui-foundation';
import type { RoleName } from '../workspace/workspace-role';
import { shortDate } from '../shared/format';
import '../shared/record-form.css';
import type { Fields, Pulse, PulseAnalytics } from './types';

type Props = {
  pulse: Pulse | null;
  role: RoleName;
  onClose: () => void;
  onStatus: (id: string, status: string) => Promise<void>;
  onRespond: (id: string, data: Fields) => Promise<void>;
  onAnalytics: (id: string) => Promise<PulseAnalytics>;
};

function Results({ result }: { result: PulseAnalytics }) {
  if (result.available)
    return (
      <div className="live-analytics" role="status">
        <b>{result.average}/5 average</b>
        <span>{result.responseCount} protected responses</span>
        <div>
          {result.distribution?.map((item) => (
            <i
              key={item.score}
              style={{ height: `${Math.max(8, item.count * 18)}px` }}
              title={`${item.score}: ${item.count}`}
            />
          ))}
        </div>
      </div>
    );
  return (
    <div className="live-analytics" role="status">
      <ShieldCheck size={18} />
      <b>{result.state === 'HIDDEN_UNTIL_CLOSED' ? 'Results hidden until close' : 'Results protected'}</b>
      <span>
        {result.responseCount} {result.responseCount === 1 ? 'response' : 'responses'} so far. {result.message}
      </span>
    </div>
  );
}

export function PulseDrawer({ pulse, role, onClose, onStatus, onRespond, onAnalytics }: Props) {
  const [pending, setPending] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [result, setResult] = useState<PulseAnalytics | null>(null);

  async function run(key: string, action: () => Promise<void>, success?: string) {
    setPending(key);
    setFeedback(null);
    try {
      await action();
      if (success) setFeedback({ tone: 'success', text: success });
    } catch (failure) {
      setFeedback({ tone: 'error', text: failure instanceof Error ? failure.message : 'Something went wrong' });
    } finally {
      setPending(null);
    }
  }
  function close() {
    setFeedback(null);
    setResult(null);
    onClose();
  }
  return (
    <Drawer
      open={Boolean(pulse)}
      title={pulse?.title ?? 'Pulse'}
      description={pulse ? `Closes ${shortDate(pulse.closesAt)} · ${pulse._count.responses} responses` : undefined}
      onClose={close}
    >
      {pulse && (
        <div className="pulse-drawer">
          <StatusBadge status={pulse.status} />
          <p>{pulse.question}</p>
          <FeedbackSurface message={feedback?.text} tone={feedback?.tone} />
          {pulse.status === 'OPEN' && !pulse.responded && (
            <form
              className="person-form"
              onSubmit={(event) => {
                event.preventDefault();
                const form = event.currentTarget;
                void run(
                  'respond',
                  () => onRespond(pulse.id, Object.fromEntries(new FormData(form))),
                  'Your anonymous response was submitted.',
                );
              }}
            >
              <fieldset className="pulse-scale-field">
                <legend>How do you feel?</legend>
                <div className="pulse-scale">
                  {[1, 2, 3, 4, 5].map((score) => (
                    <label key={score}>
                      <input type="radio" name="score" value={score} required disabled={pending !== null} />
                      <span>{score}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <label>
                Optional anonymous comment
                <textarea name="comment" maxLength={1000} disabled={pending !== null} />
              </label>
              <footer>
                <AppButton type="submit" loading={pending === 'respond'} loadingLabel="Submitting…">
                  Submit anonymous response
                </AppButton>
              </footer>
            </form>
          )}
          {pulse.responded && (
            <p className="pulse-complete">
              <CheckCircle2 size={16} /> Response submitted anonymously
            </p>
          )}
          <div className="pulse-actions">
            {role === 'HR' && pulse.status === 'DRAFT' && (
              <AppButton
                loading={pending === 'status'}
                loadingLabel="Updating…"
                onClick={() => void run('status', () => onStatus(pulse.id, 'OPEN'), 'Pulse opened.')}
              >
                Open pulse
              </AppButton>
            )}
            {role === 'HR' && pulse.status === 'OPEN' && (
              <AppButton
                variant="secondary"
                loading={pending === 'status'}
                loadingLabel="Updating…"
                onClick={() => void run('status', () => onStatus(pulse.id, 'CLOSED'), 'Pulse closed.')}
              >
                Close pulse
              </AppButton>
            )}
            {role !== 'Employee' && (
              <AppButton
                variant="secondary"
                loading={pending === 'results'}
                loadingLabel="Loading…"
                onClick={() => void run('results', async () => setResult(await onAnalytics(pulse.id)))}
              >
                {pulse.status === 'CLOSED' ? 'View protected results' : 'Check results status'}
              </AppButton>
            )}
          </div>
          {result && <Results result={result} />}
        </div>
      )}
    </Drawer>
  );
}

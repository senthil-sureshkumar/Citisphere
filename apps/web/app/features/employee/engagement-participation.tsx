'use client';

import { formatDate } from '../shared/format';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, HeartPulse, ShieldCheck } from 'lucide-react';
import { apiGet, apiRequest } from '../../api';
import {
  WorkflowEmpty as Empty,
  WorkflowHeading as Heading,
  WorkflowLoading as Loading,
  WorkflowNotice as Notice,
} from '../shared/workflow-ui';

type EngagementPulse = {
  id: string;
  title: string;
  question: string;
  status: string;
  opensAt: string;
  closesAt: string;
  responded: boolean;
};

export function EngagementParticipationPage() {
  const [pulses, setPulses] = useState<EngagementPulse[]>([]);
  const [loadedAt, setLoadedAt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setPulses(await apiGet<EngagementPulse[]>('/engagement/pulses'));
      setLoadedAt(Date.now());
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load engagement pulses');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const activePulses = useMemo(() => {
    return pulses.filter(
      (pulse) =>
        pulse.status === 'OPEN' &&
        new Date(pulse.opensAt).getTime() <= loadedAt &&
        loadedAt <= new Date(pulse.closesAt).getTime(),
    );
  }, [loadedAt, pulses]);

  async function respond(event: React.FormEvent<HTMLFormElement>, pulseId: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setSubmittingId(pulseId);
    try {
      await apiRequest(`/engagement/pulses/${pulseId}/respond`, {
        method: 'POST',
        body: JSON.stringify({ score: Number(data.score), comment: data.comment || undefined }),
      });
      setMessage('Your anonymous response was submitted.');
      form.reset();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to submit your response');
    } finally {
      setSubmittingId(null);
    }
  }

  if (loading) return <Loading label="Loading active engagement pulses" />;

  return (
    <section className="page-surface connected-page">
      <Heading
        eyebrow="Private participation"
        title="Engagement pulses"
        copy="Respond once to active workforce questions. Your identity is replaced with a protected respondent hash."
      />
      <Notice text={message} />
      <div className="pulse-grid">
        {activePulses.map((pulse) => (
          <article key={pulse.id}>
            <header>
              <span>
                <HeartPulse size={19} />
              </span>
              <div>
                <small>OPEN FOR RESPONSE</small>
                <h3>{pulse.title}</h3>
              </div>
              <strong>Closes {formatDate(pulse.closesAt)}</strong>
            </header>
            <p>{pulse.question}</p>
            {pulse.responded ? (
              <div className="pulse-complete" role="status">
                <CheckCircle2 size={16} /> Response submitted anonymously
              </div>
            ) : (
              <form onSubmit={(event) => void respond(event, pulse.id)}>
                <label>
                  How do you feel?
                  <div className="pulse-scale">
                    {[1, 2, 3, 4, 5].map((score) => (
                      <label key={score}>
                        <input type="radio" name="score" value={score} required disabled={submittingId === pulse.id} />
                        <span>{score}</span>
                      </label>
                    ))}
                  </div>
                </label>
                <label>
                  Optional anonymous comment
                  <textarea name="comment" maxLength={1000} disabled={submittingId === pulse.id} />
                </label>
                <button type="submit" disabled={submittingId === pulse.id}>
                  {submittingId === pulse.id ? 'Submitting…' : 'Submit anonymous response'}
                </button>
              </form>
            )}
            <footer>
              <span>
                <ShieldCheck size={15} /> Individual responses and organization analytics are not shown here.
              </span>
            </footer>
          </article>
        ))}
      </div>
      {!activePulses.length && <Empty label="No active engagement pulses require your response" />}
    </section>
  );
}

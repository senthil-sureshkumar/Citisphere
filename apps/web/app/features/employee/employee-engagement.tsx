'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, HeartPulse, ShieldCheck } from 'lucide-react';
import { apiGet, apiRequest } from '../../api';
import {
  AppButton,
  EmptyState,
  ErrorState,
  FeedbackSurface,
  LoadingState,
  PageHeader,
  StatusBadge,
  Textarea,
} from '../../ui-foundation';
import { formatDateTime } from '../shared/format';

type Pulse = {
  id: string;
  title: string;
  question: string;
  status: string;
  opensAt: string;
  closesAt: string;
  responded: boolean;
};

export function EmployeeEngagementPage() {
  const [rows, setRows] = useState<Pulse[]>([]);
  const [loadedAt, setLoadedAt] = useState(0);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [tone, setTone] = useState<'success' | 'error' | 'info'>('info');
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRows(await apiGet<Pulse[]>('/engagement/pulses'));
      setLoadedAt(Date.now());
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load engagement pulses');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => void load(), [load]);
  const active = useMemo(
    () =>
      rows.filter(
        (pulse) =>
          pulse.status === 'OPEN' &&
          new Date(pulse.opensAt).getTime() <= loadedAt &&
          loadedAt <= new Date(pulse.closesAt).getTime(),
      ),
    [loadedAt, rows],
  );
  async function respond(event: React.FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setPending(id);
    try {
      await apiRequest(`/engagement/pulses/${id}/respond`, {
        method: 'POST',
        body: JSON.stringify({ score: Number(data.get('score')), comment: data.get('comment') || undefined }),
      });
      form.reset();
      await load();
      setMessage('Your anonymous response was submitted.');
      setTone('success');
    } catch (submitError) {
      setMessage(submitError instanceof Error ? submitError.message : 'Unable to submit response');
      setTone('error');
    } finally {
      setPending(null);
    }
  }
  if (loading) return <LoadingState title="Loading active engagement pulses" />;
  if (error)
    return (
      <section className="page-surface">
        <ErrorState
          title="Engagement pulses could not be loaded"
          description={error}
          action={<AppButton onClick={() => void load()}>Try again</AppButton>}
        />
      </section>
    );
  return (
    <section className="page-surface employee-engagement-page">
      <PageHeader
        eyebrow="Private participation"
        title="Engagement"
        description="Respond once to eligible active pulses. Individual answers and organization analytics are not exposed here."
      />
      <FeedbackSurface message={message} tone={tone} />
      <div className="employee-pulse-list">
        {active.map((pulse) => (
          <article key={pulse.id}>
            <header>
              <span>
                <HeartPulse size={19} />
              </span>
              <div>
                <StatusBadge status={pulse.responded ? 'COMPLETED' : 'OPEN'} />
                <h3>{pulse.title}</h3>
                <small>Closes {formatDateTime(pulse.closesAt)}</small>
              </div>
            </header>
            <p>{pulse.question}</p>
            {pulse.responded ? (
              <div className="employee-pulse-complete" role="status">
                <CheckCircle2 size={17} /> Response submitted anonymously
              </div>
            ) : (
              <form onSubmit={(event) => void respond(event, pulse.id)}>
                <fieldset disabled={pending === pulse.id}>
                  <legend>How do you feel?</legend>
                  <div className="employee-pulse-scale">
                    {[1, 2, 3, 4, 5].map((score) => (
                      <label key={score}>
                        <input type="radio" name="score" value={score} required />
                        <span>{score}</span>
                      </label>
                    ))}
                  </div>
                  <label>
                    <span>Optional anonymous comment</span>
                    <Textarea name="comment" maxLength={1000} />
                  </label>
                  <AppButton loading={pending === pulse.id} loadingLabel="Submitting…">
                    Submit anonymous response
                  </AppButton>
                </fieldset>
              </form>
            )}
            <footer>
              <ShieldCheck size={15} /> Responses are protected by the existing anonymity threshold and respondent hash.
            </footer>
          </article>
        ))}
        {!active.length ? (
          <EmptyState title="No active engagement pulse" description="There is nothing awaiting your response." />
        ) : null}
      </div>
    </section>
  );
}

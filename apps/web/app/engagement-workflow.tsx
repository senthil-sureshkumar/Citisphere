'use client';

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, HeartPulse, ShieldCheck } from 'lucide-react';
import { apiGet, apiRequest } from './api';
import { PearlDateTimeInput } from './pearl-controls';
import {
  WorkflowEmpty as Empty,
  WorkflowHeading as Heading,
  WorkflowLoading as Loading,
  WorkflowNotice as Notice,
} from './workflow-ui';

import type { RoleName } from './workspace-role';
type Pulse = {
  id: string;
  title: string;
  question: string;
  status: string;
  opensAt: string;
  closesAt: string;
  minimumResponses: number;
  responded: boolean;
  _count: { responses: number };
};
type PulseAnalytics = {
  available: boolean;
  responseCount: number;
  average?: number | null;
  distribution?: Array<{ score: number; count: number }>;
  state?: 'HIDDEN_UNTIL_CLOSED' | 'BELOW_THRESHOLD' | 'AVAILABLE';
  message?: string;
};

export function EngagementPage({ role }: { role: RoleName }) {
  const [rows, setRows] = useState<Pulse[]>([]);
  const [message, setMessage] = useState('');
  const [analytics, setAnalytics] = useState<Record<string, PulseAnalytics>>({});
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setRows(await apiGet<Pulse[]>('/engagement/pulses'));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load engagement pulses');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function create(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setPending('create');
    try {
      await apiRequest('/engagement/pulses', {
        method: 'POST',
        body: JSON.stringify({ ...data, minimumResponses: Number(data.minimumResponses) }),
      });
      setMessage('Anonymous engagement pulse created as a draft.');
      form.reset();
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to create pulse');
    } finally {
      setPending(null);
    }
  }
  async function update(id: string, status: string) {
    setPending(id);
    try {
      await apiRequest(`/engagement/pulses/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      setMessage(`Pulse moved to ${status.toLowerCase()}.`);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to update pulse');
    } finally {
      setPending(null);
    }
  }
  async function respond(event: React.FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setPending(id);
    try {
      await apiRequest(`/engagement/pulses/${id}/respond`, {
        method: 'POST',
        body: JSON.stringify({ ...data, score: Number(data.score) }),
      });
      setMessage('Your anonymous response was submitted.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to submit response');
    } finally {
      setPending(null);
    }
  }
  async function analyze(id: string) {
    setPending(id);
    try {
      const result = await apiGet<PulseAnalytics>(`/engagement/pulses/${id}/analytics`);
      setAnalytics((current) => ({ ...current, [id]: result }));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load analytics');
    } finally {
      setPending(null);
    }
  }
  if (loading) return <Loading label="Loading engagement pulses" />;
  return (
    <section className="page-surface connected-page">
      <Heading
        eyebrow="Privacy-protected listening"
        title="Engagement"
        copy="Run focused pulse surveys. Results stay hidden until a pulse closes and meets its anonymity threshold; only the response count shows while it is open."
      />
      <Notice text={message} />
      {role === 'HR' && (
        <form className="live-form live-form-grid" onSubmit={create}>
          <label>
            Pulse title
            <input name="title" required />
          </label>
          <label>
            Minimum responses
            <input name="minimumResponses" type="number" min="3" max="50" defaultValue="3" required />
          </label>
          <label className="wide-field">
            Question
            <input name="question" required maxLength={500} />
          </label>
          <label>
            Opens
            <PearlDateTimeInput name="opensAt" ariaLabel="Choose pulse opening date" defaultTime="09:00" required />
          </label>
          <label>
            Closes
            <PearlDateTimeInput name="closesAt" ariaLabel="Choose pulse closing date" defaultTime="17:00" required />
          </label>
          <button className="button small" disabled={pending !== null}>
            <HeartPulse size={16} /> {pending === 'create' ? 'Creating…' : 'Create draft pulse'}
          </button>
        </form>
      )}
      <div className="pulse-grid">
        {rows.map((pulse) => (
          <article key={pulse.id}>
            <header>
              <span>
                <HeartPulse size={19} />
              </span>
              <div>
                <small>
                  {pulse.status} · {pulse._count.responses} RESPONSES
                </small>
                <h3>{pulse.title}</h3>
              </div>
              <strong>{new Date(pulse.closesAt).toLocaleDateString()}</strong>
            </header>
            <p>{pulse.question}</p>
            {pulse.status === 'OPEN' && !pulse.responded ? (
              <form onSubmit={(event) => void respond(event, pulse.id)}>
                <label>
                  How do you feel?
                  <div className="pulse-scale">
                    {[1, 2, 3, 4, 5].map((score) => (
                      <label key={score}>
                        <input type="radio" name="score" value={score} required disabled={pending !== null} />
                        <span>{score}</span>
                      </label>
                    ))}
                  </div>
                </label>
                <label>
                  Optional anonymous comment
                  <textarea name="comment" maxLength={1000} disabled={pending !== null} />
                </label>
                <button disabled={pending !== null}>
                  {pending === pulse.id ? 'Submitting…' : 'Submit anonymous response'}
                </button>
              </form>
            ) : pulse.responded ? (
              <div className="pulse-complete">
                <CheckCircle2 size={16} /> Response submitted anonymously
              </div>
            ) : null}
            <footer>
              {role === 'HR' && pulse.status === 'DRAFT' && (
                <button disabled={pending !== null} onClick={() => void update(pulse.id, 'OPEN')}>
                  {pending === pulse.id ? 'Updating…' : 'Open pulse'}
                </button>
              )}
              {role === 'HR' && pulse.status === 'OPEN' && (
                <button disabled={pending !== null} onClick={() => void update(pulse.id, 'CLOSED')}>
                  {pending === pulse.id ? 'Updating…' : 'Close pulse'}
                </button>
              )}
              {role !== 'Employee' && (
                <button disabled={pending !== null} onClick={() => void analyze(pulse.id)}>
                  {pending === pulse.id
                    ? 'Loading…'
                    : pulse.status === 'CLOSED'
                      ? 'View protected results'
                      : 'Check results status'}
                </button>
              )}
            </footer>
            {analytics[pulse.id] && (
              <div className="live-analytics" role="status">
                {analytics[pulse.id].available ? (
                  <>
                    <b>{analytics[pulse.id].average}/5 average</b>
                    <span>{analytics[pulse.id].responseCount} protected responses</span>
                    <div>
                      {analytics[pulse.id].distribution?.map((item) => (
                        <i
                          key={item.score}
                          style={{ height: `${Math.max(8, item.count * 18)}px` }}
                          title={`${item.score}: ${item.count}`}
                        />
                      ))}
                    </div>
                  </>
                ) : (
                  <>
                    <ShieldCheck size={18} />
                    <b>
                      {analytics[pulse.id].state === 'HIDDEN_UNTIL_CLOSED'
                        ? 'Results hidden until close'
                        : 'Results protected'}
                    </b>
                    <span>
                      {analytics[pulse.id].responseCount}{' '}
                      {analytics[pulse.id].responseCount === 1 ? 'response' : 'responses'} so far.{' '}
                      {analytics[pulse.id].message}
                    </span>
                  </>
                )}
              </div>
            )}
          </article>
        ))}
        {!rows.length && <Empty label="No engagement pulses available" />}
      </div>
    </section>
  );
}

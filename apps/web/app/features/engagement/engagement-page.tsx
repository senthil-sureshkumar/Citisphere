'use client';

import { useMemo, useState } from 'react';
import { HeartPulse } from 'lucide-react';
import {
  AppButton,
  DataTable,
  EmptyState,
  ErrorState,
  FeedbackSurface,
  LoadingState,
  PageHeader,
  StatusBadge,
  Tabs,
} from '../../ui-foundation';
import { PearlDateTimeInput } from '../shared/pearl-controls';
import type { RoleName } from '../workspace/workspace-role';
import { DialogForm } from '../shared/dialog-form';
import { shortDate } from '../shared/format';
import { PulseDrawer } from './pulse-drawer';
import { useEngagement } from './use-engagement';
import './engagement.css';

type Filter = 'ALL' | 'OPEN' | 'DRAFT' | 'CLOSED';
const FILTERS: Filter[] = ['ALL', 'OPEN', 'DRAFT', 'CLOSED'];

export function EngagementPage({ role }: { role: RoleName }) {
  const data = useEngagement();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState('');

  const counts = useMemo(
    () =>
      Object.fromEntries(
        FILTERS.map((f) => [f, f === 'ALL' ? data.pulses.length : data.pulses.filter((p) => p.status === f).length]),
      ) as Record<Filter, number>,
    [data.pulses],
  );
  const rows = data.pulses.filter((pulse) => filter === 'ALL' || pulse.status === filter);
  const open = data.pulses.find((pulse) => pulse.id === openId) ?? null;

  if (data.loading) return <LoadingState title="Loading engagement pulses" />;
  if (data.error && !data.pulses.length)
    return (
      <ErrorState
        title="Engagement pulses could not be loaded"
        description={data.error}
        action={<AppButton onClick={() => void data.reload()}>Try again</AppButton>}
      />
    );
  return (
    <section className="page-surface engagement-page">
      <PageHeader
        eyebrow="Privacy-protected listening"
        title="Engagement"
        description="Run focused pulse surveys. Results stay hidden until a pulse closes and meets its anonymity threshold."
        action={
          role === 'HR' ? (
            <AppButton onClick={() => setCreating(true)}>
              <HeartPulse size={16} /> New pulse
            </AppButton>
          ) : undefined
        }
      />
      <FeedbackSurface message={notice} tone="success" />
      <FeedbackSurface message={data.error} tone="error" />
      <Tabs
        label="Pulse status"
        value={filter}
        onChange={setFilter}
        tabs={FILTERS.map((value) => ({
          value,
          label: value === 'ALL' ? 'All pulses' : value.charAt(0) + value.slice(1).toLowerCase(),
          count: counts[value],
        }))}
      />
      <DataTable
        label="Engagement pulses"
        empty={
          rows.length ? undefined : (
            <EmptyState
              title="No pulses in this view"
              description="Pulses appear here once they are created."
              compact
            />
          )
        }
      >
        <table>
          <thead>
            <tr>
              <th>Pulse</th>
              <th>Closes</th>
              <th>Responses</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((pulse) => (
              <tr
                key={pulse.id}
                className="is-clickable"
                tabIndex={0}
                onClick={() => setOpenId(pulse.id)}
                onKeyDown={(event) => event.key === 'Enter' && setOpenId(pulse.id)}
              >
                <td>
                  <strong>{pulse.title}</strong>
                  <small>{pulse.question}</small>
                </td>
                <td>{shortDate(pulse.closesAt)}</td>
                <td>{pulse._count.responses}</td>
                <td>
                  <StatusBadge status={pulse.status} />
                  {pulse.responded && <small>You responded</small>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </DataTable>
      <PulseDrawer
        pulse={open}
        role={role}
        onClose={() => setOpenId(null)}
        onStatus={data.setStatus}
        onRespond={data.respond}
        onAnalytics={data.analytics}
      />
      {creating && (
        <DialogForm
          title="New engagement pulse"
          description="Created as a draft; open it when ready."
          submitLabel="Create draft pulse"
          onClose={() => setCreating(false)}
          onSubmit={async (fields) => {
            await data.create(fields);
            setNotice('Anonymous engagement pulse created as a draft.');
          }}
        >
          <label>
            Pulse title
            <input name="title" required />
          </label>
          <label>
            Minimum responses
            <input name="minimumResponses" type="number" min="3" max="50" defaultValue="3" required />
          </label>
          <label className="full">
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
        </DialogForm>
      )}
    </section>
  );
}

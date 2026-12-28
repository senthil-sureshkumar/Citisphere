'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiGet, apiRequest } from '../../api';
import { formatDateTime } from '../shared/format';

type Endpoint = { id: string; url: string; events: string[]; active: boolean };
type Delivery = {
  id: string;
  endpointId: string;
  event: string;
  success: boolean;
  responseStatus: number | null;
  error: string | null;
  createdAt: string;
};

/** HR-only: send signed events (such as an approved leave request) to another system. */
export function WebhooksPanel() {
  const [endpoints, setEndpoints] = useState<Endpoint[]>([]);
  const [deliveries, setDeliveries] = useState<Delivery[]>([]);
  const [events, setEvents] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [url, setUrl] = useState('');
  const [secret, setSecret] = useState('');
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    try {
      const [list, available] = await Promise.all([
        apiGet<{ endpoints: Endpoint[]; recentDeliveries: Delivery[] }>('/webhooks'),
        apiGet<string[]>('/webhooks/events'),
      ]);
      setEndpoints(list.endpoints);
      setDeliveries(list.recentDeliveries);
      setEvents(available.filter((event) => event !== 'webhook.test'));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to load webhooks');
    }
  }, []);
  useEffect(() => void load(), [load]);

  async function run(action: () => Promise<unknown>, done: string) {
    try {
      await action();
      setMessage(done);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Request failed');
    }
  }

  async function create(event: React.FormEvent) {
    event.preventDefault();
    try {
      const created = await apiRequest<{ secret: string }>('/webhooks', {
        method: 'POST',
        body: JSON.stringify({ url, events: selected.length ? selected : events }),
      });
      setSecret(created.secret);
      setUrl('');
      setMessage('Webhook created. Copy the signing secret now; it is shown only once.');
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Unable to create webhook');
    }
  }

  return (
    <section className="page-surface admin-workflow" aria-labelledby="webhooks-title">
      <h2 id="webhooks-title">Webhooks</h2>
      <p>
        Send a signed message to another system when something happens. Each delivery carries an X-CitiSphere-Signature
        header (HMAC-SHA256 over the timestamp and body) so the receiver can verify it came from CitiSphere. Only HTTPS
        addresses on the public internet are accepted.
      </p>
      {message && <p role="status">{message}</p>}
      {secret && (
        <p className="payroll-preview">
          <strong>Signing secret</strong>
          <code>{secret}</code>
          <small>Store it in the receiving system. It cannot be shown again.</small>
        </p>
      )}
      <form onSubmit={create} className="time-form">
        <input
          type="url"
          required
          value={url}
          onChange={(event) => setUrl(event.target.value)}
          placeholder="https://example.com/hooks/citisphere"
          aria-label="Webhook URL"
        />
        {events.map((name) => (
          <label key={name}>
            <input
              type="checkbox"
              checked={selected.includes(name)}
              onChange={(event) =>
                setSelected((current) =>
                  event.target.checked ? [...current, name] : current.filter((entry) => entry !== name),
                )
              }
            />{' '}
            {name}
          </label>
        ))}
        <button type="submit" className="admin-primary">
          Add webhook
        </button>
      </form>
      {endpoints.map((endpoint) => (
        <article key={endpoint.id}>
          <div>
            <b>{endpoint.url}</b>
            <small>
              {endpoint.events.join(', ')} · {endpoint.active ? 'active' : 'paused'}
            </small>
          </div>
          <button
            type="button"
            onClick={() =>
              void run(
                () => apiRequest(`/webhooks/${endpoint.id}/test`, { method: 'POST', body: '{}' }),
                'Test delivery sent. See the delivery log below.',
              )
            }
          >
            Send test
          </button>
          <button
            type="button"
            onClick={() =>
              void run(
                () =>
                  apiRequest(`/webhooks/${endpoint.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ active: !endpoint.active }),
                  }),
                endpoint.active ? 'Webhook paused.' : 'Webhook resumed.',
              )
            }
          >
            {endpoint.active ? 'Pause' : 'Resume'}
          </button>
          <button
            type="button"
            onClick={() =>
              void run(() => apiRequest(`/webhooks/${endpoint.id}`, { method: 'DELETE' }), 'Webhook removed.')
            }
          >
            Delete
          </button>
        </article>
      ))}
      {!endpoints.length && <p>No webhooks yet.</p>}
      {deliveries.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>Event</th>
              <th>Result</th>
            </tr>
          </thead>
          <tbody>
            {deliveries.map((delivery) => (
              <tr key={delivery.id}>
                <td>{formatDateTime(delivery.createdAt)}</td>
                <td>{delivery.event}</td>
                <td>{delivery.success ? `Delivered (${delivery.responseStatus})` : (delivery.error ?? 'Failed')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

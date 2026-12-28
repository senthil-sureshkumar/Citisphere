'use client';

import { formatDate, formatDateTime } from '../shared/format';
import { Laptop, Smartphone } from 'lucide-react';
import { WorkflowLoading as Loading } from '../shared/workflow-ui';
import type { AccountSecurityState } from './use-account-security';

export function SessionsCard({ g }: { g: AccountSecurityState }) {
  const { sessions, loading, revoke, device } = g;
  return (
    <section className="security-card session-card">
      <header>
        <span>
          <Laptop size={20} />
        </span>
        <div>
          <h3>Signed-in devices</h3>
          <p>
            {sessions.length} active {sessions.length === 1 ? 'session' : 'sessions'}
          </p>
        </div>
      </header>
      {loading ? (
        <Loading />
      ) : (
        <div className="session-list">
          {sessions.map((item) => (
            <article key={item.id}>
              <span>
                {device(item.userAgent) === 'Mobile device' ? <Smartphone size={18} /> : <Laptop size={18} />}
              </span>
              <div>
                <b>
                  {device(item.userAgent)} {item.current && <em>THIS DEVICE</em>}
                </b>
                <small>Last active {formatDateTime(item.lastSeenAt)}</small>
                <small>
                  {item.ipAddress || 'Network address unavailable'} · expires {formatDate(item.expiresAt)}
                </small>
              </div>
              {!item.current && <button onClick={() => void revoke(item.id)}>Sign out</button>}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

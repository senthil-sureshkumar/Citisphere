'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { History, RefreshCw } from 'lucide-react';
import { apiGet } from '../../api';
import { Pager } from '../shared/pager';
import '../shared/record-form.css';
import {
  AppButton,
  DataTable,
  EmptyState,
  ErrorState,
  FilterBar,
  LoadingState,
  PageHeader,
  SearchField,
  Select,
  StatusBadge,
  formatStatus,
} from '../../ui-foundation';
import { formatDateTime } from '../shared/format';

type AuditEvent = {
  id: string;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  createdAt: string;
  actor?: { email: string; employee?: { firstName: string; lastName: string } | null } | null;
};

const AUDIT_PAGE_SIZE = 25;

export function AuditLogsPage() {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [pageState, setPageState] = useState({ key: '', page: 1 });
  const [query, setQuery] = useState('');
  const [actor, setActor] = useState('');
  const [action, setAction] = useState('');
  const [resource, setResource] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setEvents(await apiGet<AuditEvent[]>('/audit'));
    } catch (reason) {
      setEvents([]);
      setError(reason instanceof Error ? reason.message : 'Unable to load the audit ledger');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const actors = useMemo(
    () => Array.from(new Set(events.map((event) => event.actor?.email).filter(Boolean) as string[])).sort(),
    [events],
  );
  const actions = useMemo(() => Array.from(new Set(events.map((event) => event.action))).sort(), [events]);
  const resources = useMemo(() => Array.from(new Set(events.map((event) => event.resourceType))).sort(), [events]);
  const filterKey = [query, actor, action, resource].join('|');
  const page = pageState.key === filterKey ? pageState.page : 1;
  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return events.filter((event) => {
      const actorName = event.actor?.employee
        ? `${event.actor.employee.firstName} ${event.actor.employee.lastName}`
        : event.actor?.email || 'System';
      return (
        (!actor || event.actor?.email === actor) &&
        (!action || event.action === action) &&
        (!resource || event.resourceType === resource) &&
        (!search || `${actorName} ${event.action} ${event.resourceType}`.toLowerCase().includes(search))
      );
    });
  }, [action, actor, events, query, resource]);

  return (
    <section className="page-surface hr-audit-page">
      <PageHeader
        eyebrow="Governance ledger"
        title="Audit logs"
        description="Review organization-scoped business and security events. Sensitive payloads and secrets are never rendered."
        action={
          <AppButton variant="secondary" onClick={() => void load()} loading={loading}>
            <RefreshCw size={16} /> Refresh
          </AppButton>
        }
      />
      <FilterBar
        result={
          <>
            <b>{filtered.length}</b> of {events.length} recent events
          </>
        }
      >
        <SearchField
          aria-label="Search audit events"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search actor, action or resource"
        />
        <Select aria-label="Filter audit actor" value={actor} onChange={(event) => setActor(event.target.value)}>
          <option value="">All actors</option>
          {actors.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </Select>
        <Select aria-label="Filter audit action" value={action} onChange={(event) => setAction(event.target.value)}>
          <option value="">All actions</option>
          {actions.map((value) => (
            <option key={value}>{formatStatus(value)}</option>
          ))}
        </Select>
        <Select
          aria-label="Filter resource type"
          value={resource}
          onChange={(event) => setResource(event.target.value)}
        >
          <option value="">All resources</option>
          {resources.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </Select>
      </FilterBar>
      {loading && !events.length ? (
        <LoadingState
          title="Loading audit events"
          description="Reading the latest organization-scoped ledger entries."
        />
      ) : error ? (
        <ErrorState
          title="Audit logs could not be loaded"
          description={error}
          action={<AppButton onClick={() => void load()}>Try again</AppButton>}
        />
      ) : filtered.length ? (
        <>
          <DataTable label="Organization audit events">
            <table>
              <thead>
                <tr>
                  <th>Actor</th>
                  <th>Action</th>
                  <th>Resource</th>
                  <th>Time</th>
                </tr>
              </thead>
              <tbody>
                {filtered.slice((page - 1) * AUDIT_PAGE_SIZE, page * AUDIT_PAGE_SIZE).map((event) => {
                  const actorName = event.actor?.employee
                    ? `${event.actor.employee.firstName} ${event.actor.employee.lastName}`
                    : event.actor?.email || 'System';
                  return (
                    <tr key={event.id}>
                      <td>
                        <b>{actorName}</b>
                        {event.actor?.employee && <small>{event.actor.email}</small>}
                      </td>
                      <td>
                        <StatusBadge status={event.action} />
                      </td>
                      <td>
                        <b>{formatStatus(event.resourceType)}</b>
                        <small>{event.resourceId ? `ID ${event.resourceId.slice(0, 8)}` : 'Organization event'}</small>
                      </td>
                      <td>
                        <time dateTime={event.createdAt}>{formatDateTime(event.createdAt)}</time>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </DataTable>
          <Pager
            page={page}
            pageSize={AUDIT_PAGE_SIZE}
            total={filtered.length}
            onChange={(next) => setPageState({ key: filterKey, page: next })}
          />
        </>
      ) : (
        <EmptyState
          title="No audit events match"
          description="Adjust the search or filters to review other recent organization events."
          action={
            <AppButton
              variant="secondary"
              onClick={() => {
                setQuery('');
                setActor('');
                setAction('');
                setResource('');
              }}
            >
              <History size={16} /> Clear filters
            </AppButton>
          }
        />
      )}
    </section>
  );
}

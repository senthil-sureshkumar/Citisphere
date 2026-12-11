'use client';

import { formatDate } from '../shared/format';
import { PearlMonthInput } from '../shared/pearl-controls';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { CalendarDays, Clock3 } from 'lucide-react';
import { apiRequest } from '../../api';
import {
  AppButton,
  DataTable,
  EmptyState,
  ErrorState,
  FeedbackSurface,
  FilterBar,
  FormField,
  LoadingState,
  PageHeader,
  SectionHeader,
  Select,
  StatCard,
  StatusBadge,
} from '../../ui-foundation';
import {
  type Shift,
  type Attendance,
  attendanceRead,
  shiftNote,
  hoursBetween,
  monthValue,
  sameMonth,
  monthRange,
} from '../time/model';

export function EmployeeAttendancePage() {
  const [today, setToday] = useState<Attendance | null>(null);
  const [history, setHistory] = useState<Attendance[]>([]);
  const [month, setMonth] = useState(monthValue());
  const [status, setStatus] = useState('ALL');
  const [message, setMessage] = useState('');
  const [tone, setTone] = useState<'success' | 'error' | 'info'>('info');
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [shift, setShift] = useState<Shift | null>(null);
  const [shareLocation, setShareLocation] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const range = monthRange(month);
      const [todayEntry, entries, myShift] = await Promise.all([
        attendanceRead<Attendance | null>('/attendance/today'),
        attendanceRead<Attendance[]>(`/attendance?from=${range.from}&to=${range.to}`),
        attendanceRead<Shift | null>('/attendance/my-shift').catch(() => null),
      ]);
      setShift(myShift && myShift.id ? myShift : null);
      setToday(todayEntry);
      setHistory(entries);
    } catch (error) {
      setLoadFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to load attendance');
      setTone('error');
    } finally {
      setLoading(false);
    }
  }, [month]);

  useEffect(() => void load(), [load]);
  useEffect(() => {
    if (!today?.checkInAt || today.checkOutAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [today]);

  async function act(kind: 'check-in' | 'check-out') {
    setUpdating(true);
    try {
      let body: Record<string, number> = {};
      if (kind === 'check-in' && shareLocation) {
        // Only when the employee ticks the box; the browser asks for permission and the API stores ~100 m precision.
        const position = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 10_000 }),
        ).catch(() => null);
        if (position) body = { latitude: position.coords.latitude, longitude: position.coords.longitude };
      }
      await apiRequest(`/attendance/${kind}`, { method: 'POST', body: JSON.stringify(body) });
      await load();
      setMessage(kind === 'check-in' ? 'Checked in successfully.' : 'Checked out successfully.');
      setTone('success');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Attendance update failed');
      setTone('error');
    } finally {
      setUpdating(false);
    }
  }

  const monthRows = useMemo(() => history.filter((entry) => sameMonth(entry.workDate, month)), [history, month]);
  const visibleRows = status === 'ALL' ? monthRows : monthRows.filter((entry) => entry.status === status);
  const completed = monthRows.filter((entry) => entry.checkOutAt);
  const monthlyHours = completed.reduce((total, entry) => total + hoursBetween(entry), 0);
  const todayStatus = today?.checkOutAt ? 'COMPLETE' : today ? 'CHECKED_IN' : 'NOT_STARTED';

  if (loading) return <LoadingState title="Loading your attendance" />;
  if (loadFailed)
    return (
      <section className="page-surface">
        <ErrorState
          title="Attendance could not be loaded"
          description={message}
          action={<AppButton onClick={() => void load()}>Try again</AppButton>}
        />
      </section>
    );

  return (
    <section className="page-surface employee-attendance-page">
      <PageHeader
        eyebrow="Live workday"
        title="Attendance"
        description="Record your own workday and review stored attendance history."
        action={
          !today ? (
            <AppButton loading={updating} loadingLabel="Checking in…" onClick={() => void act('check-in')}>
              <Clock3 size={16} /> Check in
            </AppButton>
          ) : !today.checkOutAt ? (
            <AppButton loading={updating} loadingLabel="Checking out…" onClick={() => void act('check-out')}>
              <Clock3 size={16} /> Check out
            </AppButton>
          ) : undefined
        }
      />
      <FeedbackSurface message={message} tone={tone} />
      {shift && (
        <p className="attendance-shift-note">
          Your shift: <strong>{shift.name}</strong> {shift.start}–{shift.end}. Late is counted after a{' '}
          {shift.graceMinutes}
          -minute grace period.
        </p>
      )}
      {!today && (
        <label className="attendance-location-optin">
          <input type="checkbox" checked={shareLocation} onChange={(event) => setShareLocation(event.target.checked)} />
          Share my approximate location when I check in (optional, about 100 m precision, visible to HR)
        </label>
      )}
      <section className="attendance-today-card">
        <div>
          <small>Today’s status</small>
          <StatusBadge status={todayStatus} />
          <strong>{today ? `${hoursBetween(today, now).toFixed(1)} hours` : 'Ready to begin'}</strong>
        </div>
        <dl>
          <div>
            <dt>Check in</dt>
            <dd>
              {today?.checkInAt
                ? new Date(today.checkInAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : 'Not recorded'}
            </dd>
          </div>
          <div>
            <dt>Check out</dt>
            <dd>
              {today?.checkOutAt
                ? new Date(today.checkOutAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : 'Not recorded'}
            </dd>
          </div>
          <div>
            <dt>Worked</dt>
            <dd>{today ? `${hoursBetween(today, now).toFixed(1)} hours` : '0.0 hours'}</dd>
          </div>
        </dl>
      </section>
      <div className="ui-stat-grid">
        <StatCard
          label="Recorded days"
          value={monthRows.length}
          note="Entries in selected month"
          icon={<CalendarDays size={18} />}
          tone="info"
        />
        <StatCard
          label="Completed days"
          value={completed.length}
          note="Check-in and check-out recorded"
          icon={<Clock3 size={18} />}
          tone="success"
        />
        <StatCard
          label="Recorded hours"
          value={monthlyHours.toFixed(1)}
          note="Completed entries only"
          icon={<Clock3 size={18} />}
          tone="neutral"
        />
      </div>
      <FilterBar>
        <FormField label="Month">
          <PearlMonthInput value={month} onValueChange={setMonth} ariaLabel="Month" />
        </FormField>
        <FormField label="Status">
          <Select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="ALL">All statuses</option>
            {[...new Set(monthRows.map((entry) => entry.status))].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </Select>
        </FormField>
      </FilterBar>
      <div className="attendance-layout">
        <AttendanceCalendar month={month} entries={monthRows} />
        <section>
          <SectionHeader title="Attendance history" description="Times and duration from stored attendance entries." />
          <DataTable
            label="Attendance history"
            empty={
              !visibleRows.length ? (
                <EmptyState
                  title="No attendance records"
                  description="No entries match the selected month and status."
                  compact
                />
              ) : undefined
            }
          >
            {visibleRows.length ? (
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Check in</th>
                    <th>Check out</th>
                    <th>Worked</th>
                    <th>Shift</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((entry) => (
                    <tr key={entry.id}>
                      <td>{formatDate(entry.workDate)}</td>
                      <td>
                        {new Date(entry.checkInAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td>
                        {entry.checkOutAt
                          ? new Date(entry.checkOutAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                          : 'Active'}
                      </td>
                      <td>{entry.checkOutAt ? `${hoursBetween(entry).toFixed(1)}h` : 'In progress'}</td>
                      <td>{shiftNote(entry.metrics)}</td>
                      <td>
                        <StatusBadge status={entry.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </DataTable>
        </section>
      </div>
    </section>
  );
}

function AttendanceCalendar({ month, entries }: { month: string; entries: Attendance[] }) {
  const [year, monthIndex] = month.split('-').map(Number);
  const days = new Date(year, monthIndex, 0).getDate();
  const offset = new Date(year, monthIndex - 1, 1).getDay();
  const byDay = new Map(entries.map((entry) => [new Date(entry.workDate).getDate(), entry]));
  return (
    <section className="attendance-calendar">
      <SectionHeader title="Monthly calendar" description="Recorded workdays for the selected month." />
      <div className="attendance-weekdays" aria-hidden="true">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
          <span key={day}>{day}</span>
        ))}
      </div>
      <div className="attendance-calendar-grid">
        {Array.from({ length: offset }, (_, index) => (
          <span key={`blank-${index}`} />
        ))}
        {Array.from({ length: days }, (_, index) => {
          const day = index + 1;
          const entry = byDay.get(day);
          return (
            <div key={day} className={entry ? 'has-entry' : ''}>
              <b>{day}</b>
              {entry ? (
                <>
                  <StatusBadge status={entry.status} />
                  <small className="attendance-calendar-mobile-status">
                    {entry.status === 'COMPLETED' ? 'Done' : entry.status.replaceAll('_', ' ')}
                  </small>
                </>
              ) : (
                <small>No record</small>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

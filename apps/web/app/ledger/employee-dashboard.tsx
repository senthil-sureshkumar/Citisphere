'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { loadEmployeeOverview, type EmployeeOverview, type Personal } from './employee-overview-data';
import { MetricTiles, OverviewBriefing, type MetricTile } from './overview-hero';
import { ErrorPanel, LoadingPanel } from './states';

const attendanceLabel: Record<Personal['attendanceStatus'], string> = {
  NOT_STARTED: 'Not started',
  CHECKED_IN: 'Checked in',
  COMPLETE: 'Day complete',
};

const plural = (count: number, singular: string, many: string) => `${count} ${count === 1 ? singular : many}`;

function summary(personal: Personal, unread: EmployeeOverview['unread']) {
  const parts: string[] = [];
  parts.push(
    personal.pendingLeaveRequests > 0
      ? `${plural(personal.pendingLeaveRequests, 'leave request is', 'leave requests are')} waiting for a decision.`
      : 'No leave requests are waiting.',
  );
  if (unread.status === 'ready' && unread.value > 0)
    parts.push(`${plural(unread.value, 'notification is', 'notifications are')} unread.`);
  return parts.join(' ');
}

function tiles(personal: Personal): MetricTile[] {
  return [
    {
      key: 'leave',
      label: 'Leave available',
      note: 'Days left this year',
      accent: 'peach',
      value: personal.availableLeaveDays,
    },
    {
      key: 'requests',
      label: 'Requests pending',
      note: 'Leave awaiting a decision',
      accent: 'rose',
      value: personal.pendingLeaveRequests,
    },
    {
      key: 'goals',
      label: 'Goals',
      note: personal.activeGoals > 0 ? `${personal.goalProgress}% average progress` : 'Nothing to measure yet',
      accent: 'butter',
      value: personal.activeGoals > 0 ? `${personal.activeGoals} active` : 'None active',
    },
    {
      key: 'today',
      label: 'Today',
      note: 'Attendance',
      accent: 'mauve',
      value: attendanceLabel[personal.attendanceStatus],
    },
  ];
}

const shortDate = (value: string) =>
  new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** The employee's own overview: only the signed-in person's figures, from the dashboard summary. */
export function EmployeeDashboard() {
  const [overview, setOverview] = useState<EmployeeOverview | null>(null);
  const load = useCallback(() => {
    setOverview(null);
    loadEmployeeOverview().then(setOverview);
  }, []);
  useEffect(load, [load]);

  if (!overview) return <LoadingPanel label="Loading overview" />;
  if (overview.personal.status === 'failed')
    return <ErrorPanel title="The overview could not be loaded" message={overview.personal.message} onRetry={load} />;
  const personal = overview.personal.value;

  return (
    <>
      <div className="cl-overview-top">
        <OverviewBriefing
          firstName={overview.firstName}
          organizationName={overview.organizationName}
          summary={summary(personal, overview.unread)}
          actions={
            <>
              <Link className="cl-button" href="/app/leave">
                Request leave
              </Link>
              <Link className="cl-button is-secondary" href="/app/attendance">
                {personal.attendanceStatus === 'NOT_STARTED' ? 'Check in' : 'Open attendance'}
              </Link>
            </>
          }
        />
        <section className="cl-headcount" aria-labelledby="learning-title">
          <h2 id="learning-title">Your learning</h2>
          <p className="cl-headcount-number">{personal.learningProgress}%</p>
          <p className="cl-headcount-trend">
            {personal.learningMinutes > 0
              ? `${plural(personal.learningMinutes, 'minute', 'minutes')} of learning recorded`
              : 'No learning time recorded yet'}
          </p>
        </section>
      </div>
      <MetricTiles label="Your figures" tiles={tiles(personal)} />

      <section className="cl-panel cl-shortcuts" aria-labelledby="shortcuts-title">
        <h2 id="shortcuts-title">Your workspace</h2>
        <ul>
          <li>
            <Link href="/app/profile">My profile</Link>
          </li>
          <li>
            <Link href="/app/pay">
              Pay and documents
              {personal.latestPayDate ? <small> · latest pay {shortDate(personal.latestPayDate)}</small> : null}
            </Link>
          </li>
          <li>
            <Link href="/app/goals">Goals and reviews</Link>
          </li>
          <li>
            <Link href="/app/requests">
              Requests and activity
              {overview.unread.status === 'ready' && overview.unread.value > 0 ? (
                <small> · {plural(overview.unread.value, 'unread notification', 'unread notifications')}</small>
              ) : null}
            </Link>
          </li>
        </ul>
      </section>
    </>
  );
}

'use client';

import { formatDate, formatDateTime } from '../shared/format';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BookOpen, Clock3, FileText, MessageSquare, Plane, Target, WalletCards } from 'lucide-react';
import { type ApiDashboard, apiFileUrl, apiGet, apiRequest } from '../../api';
import {
  ActionPanel,
  AppButton,
  Avatar,
  EmptyState,
  ErrorState,
  FeedbackSurface,
  PageHeader,
  SectionHeader,
  Skeleton,
  StatCard,
  StatusBadge,
  Timeline,
} from '../../ui-foundation';
import type { RoleName } from '../workspace/workspace-role';

type HomeProfile = {
  id: string;
  firstName: string;
  lastName: string;
  jobTitle: string;
  profilePhoto?: { updatedAt: string } | null;
};
type Attendance = {
  id: string;
  status: string;
  checkInAt: string;
  checkOutAt?: string | null;
};
type Notification = { id: string; title: string; body: string; status: string; createdAt: string };
type Goal = {
  id: string;
  title: string;
  status: string;
  progress: number;
  targetDate: string;
  employee: { id: string };
};
type Review = { id: string; cycleName: string; status: string; dueDate: string; employee: { id: string } };
type LeaveRequest = { id: string; startDate: string; endDate: string; status: string; policy: { name: string } };
type UpcomingItem = { id: string; title: string; description: string; date: string; route: string; status: string };

function durationLabel(minutes: number) {
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export function EmployeeHomePage({
  role,
  profileName,
  position,
  dashboard,
  onOpen,
  onRefreshDashboard,
}: {
  role: RoleName;
  profileName: string;
  position: string;
  dashboard: ApiDashboard;
  onOpen: (view: string) => void;
  onRefreshDashboard: () => Promise<void>;
}) {
  const [profile, setProfile] = useState<HomeProfile | null>(null);
  const [attendance, setAttendance] = useState<Attendance | null>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [upcoming, setUpcoming] = useState<UpcomingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [message, setMessage] = useState('');
  const [attendancePending, setAttendancePending] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const personal = dashboard.personal;

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [employee, today, notificationRows, goals, reviews, leaveRequests] = await Promise.all([
        apiGet<HomeProfile>('/profile/me'),
        apiGet<Attendance | null>('/attendance/today'),
        apiGet<Notification[]>('/notifications'),
        apiGet<Goal[]>('/talent/goals?scope=mine'),
        apiGet<Review[]>('/talent/reviews?scope=mine'),
        apiGet<LeaveRequest[]>('/leave/requests?scope=mine'),
      ]);
      setProfile(employee);
      setAttendance(today);
      setNotifications(notificationRows.slice(0, 4));
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const items: UpcomingItem[] = [
        ...goals
          .filter((item) => item.employee.id === employee.id && !['COMPLETED', 'CANCELED'].includes(item.status))
          .map((item) => ({
            id: `goal-${item.id}`,
            title: item.title,
            description: `${item.progress}% complete`,
            date: item.targetDate,
            route: 'Goals & Performance',
            status: item.status,
          })),
        ...reviews
          .filter((item) => item.employee.id === employee.id && !['COMPLETED', 'CANCELED'].includes(item.status))
          .map((item) => ({
            id: `review-${item.id}`,
            title: item.cycleName,
            description: 'Performance review deadline',
            date: item.dueDate,
            route: 'Goals & Performance',
            status: item.status,
          })),
        ...leaveRequests
          .filter((item) => item.status === 'APPROVED' && new Date(item.endDate) >= todayStart)
          .map((item) => ({
            id: `leave-${item.id}`,
            title: `${item.policy.name} leave`,
            description: `Through ${formatDate(item.endDate)}`,
            date: item.startDate,
            route: 'Leave',
            status: item.status,
          })),
      ];
      setUpcoming(items.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()).slice(0, 5));
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load today’s personal details');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!attendance?.checkInAt || attendance.checkOutAt) return;
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [attendance]);

  const workedMinutes = useMemo(() => {
    if (!attendance?.checkInAt) return personal?.workedMinutes ?? 0;
    const end = attendance.checkOutAt ? new Date(attendance.checkOutAt).getTime() : now;
    return Math.max(0, Math.floor((end - new Date(attendance.checkInAt).getTime()) / 60_000));
  }, [attendance, now, personal?.workedMinutes]);

  async function updateAttendance(action: 'check-in' | 'check-out') {
    setAttendancePending(true);
    setMessage('');
    try {
      await apiRequest(`/attendance/${action}`, { method: 'POST', body: '{}' });
      await Promise.all([load(), onRefreshDashboard()]);
      setMessage(action === 'check-in' ? 'Your workday has started.' : 'Your workday has been completed.');
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Attendance could not be updated');
    } finally {
      setAttendancePending(false);
    }
  }

  const photoUrl = profile?.profilePhoto
    ? apiFileUrl(`/profile/photo?v=${encodeURIComponent(profile.profilePhoto.updatedAt)}`)
    : undefined;
  const attendanceStatus = attendance?.checkOutAt ? 'COMPLETE' : attendance ? 'CHECKED_IN' : 'NOT_STARTED';
  const displayName = profile ? `${profile.firstName} ${profile.lastName}` : profileName;

  return (
    <section className="page-surface employee-home-page">
      <PageHeader
        eyebrow={`My workspace · ${position}`}
        title={`Good ${new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}, ${displayName.split(' ')[0]}`}
        description={new Date().toLocaleDateString(undefined, {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
        })}
        meta={<span>{role === 'Employee' ? 'Personal employee workspace' : `Personal workspace · ${role}`}</span>}
        action={<Avatar name={displayName} src={photoUrl} size="medium" />}
      />
      <FeedbackSurface message={message} />

      <section className="employee-home-today">
        <div>
          <SectionHeader title="Today" description="Your current workday, recorded against your employee identity." />
          <StatusBadge status={attendanceStatus} />
          <strong>{attendance ? durationLabel(workedMinutes) : 'Ready to begin'}</strong>
          <small>
            {attendance?.checkInAt
              ? `Checked in ${new Date(attendance.checkInAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
              : 'No check-in recorded today'}
            {attendance?.checkOutAt
              ? ` · Checked out ${new Date(attendance.checkOutAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
              : ''}
          </small>
        </div>
        {!attendance ? (
          <AppButton
            loading={attendancePending}
            loadingLabel="Checking in…"
            onClick={() => void updateAttendance('check-in')}
          >
            <Clock3 size={16} /> Check in
          </AppButton>
        ) : !attendance.checkOutAt ? (
          <AppButton
            loading={attendancePending}
            loadingLabel="Checking out…"
            onClick={() => void updateAttendance('check-out')}
          >
            <Clock3 size={16} /> Check out
          </AppButton>
        ) : (
          <AppButton variant="secondary" onClick={() => onOpen('Attendance')}>
            View attendance
          </AppButton>
        )}
      </section>

      <div className="ui-stat-grid employee-home-stats">
        <StatCard
          label="Available leave"
          value={`${personal?.availableLeaveDays ?? 0} days`}
          note={`${personal?.pendingLeaveRequests ?? 0} pending request${personal?.pendingLeaveRequests === 1 ? '' : 's'}`}
          icon={<Plane size={18} />}
          tone="success"
        />
        <StatCard
          label="Active goals"
          value={personal?.activeGoals ?? 0}
          note={`${personal?.goalProgress ?? 0}% average progress`}
          icon={<Target size={18} />}
          tone="info"
        />
        <StatCard
          label="Pending requests"
          value={personal?.pendingLeaveRequests ?? 0}
          note="Leave decisions awaiting review"
          icon={<MessageSquare size={18} />}
          tone="warning"
        />
        <StatCard
          label="Learning progress"
          value={`${personal?.learningProgress ?? 0}%`}
          note={`${personal?.learningMinutes ?? 0} minutes completed`}
          icon={<BookOpen size={18} />}
          tone="info"
        />
      </div>

      <SectionHeader title="Quick actions" description="Open the real workflow needed for your next task." />
      <div className="employee-home-actions">
        {[
          ['Apply leave', 'Review balances and request time away.', 'Leave', Plane],
          ['View payslip', 'Open your private payroll records.', 'Payroll & Documents', WalletCards],
          ['Raise request', 'Ask People Operations for support.', 'Requests & Activity', MessageSquare],
          ['View documents', 'Open your protected employee files.', 'Payroll & Documents', FileText],
          ['Continue learning', 'Resume enrolled courses.', 'Analytics & Learning', BookOpen],
        ].map(([title, description, route, Icon]) => (
          <ActionPanel
            key={String(title)}
            title={String(title)}
            description={String(description)}
            icon={<Icon size={18} />}
            action={
              <AppButton variant="ghost" onClick={() => onOpen(String(route))}>
                Open
              </AppButton>
            }
          />
        ))}
      </div>

      {loading ? (
        <div className="employee-home-columns" role="status" aria-label="Loading personal updates">
          <Skeleton lines={5} />
          <Skeleton lines={5} />
        </div>
      ) : loadError ? (
        <ErrorState
          title="Personal updates could not be loaded"
          description={loadError}
          action={<AppButton onClick={() => void load()}>Try again</AppButton>}
        />
      ) : (
        <div className="employee-home-columns">
          <section>
            <SectionHeader title="Upcoming" description="Approved leave and recorded goal or review deadlines." />
            {upcoming.length ? (
              <Timeline
                items={upcoming.map((item) => ({
                  id: item.id,
                  title: item.title,
                  description: item.description,
                  time: formatDate(item.date),
                  status: item.status,
                }))}
              />
            ) : (
              <EmptyState
                title="Nothing upcoming"
                description="No approved leave or recorded deadlines are due."
                compact
              />
            )}
          </section>
          <section>
            <SectionHeader
              title="Notifications"
              description="Your latest personal notifications. Cross-domain activity remains separate."
              action={
                <AppButton variant="ghost" onClick={() => onOpen('Requests & Activity')}>
                  Open inbox
                </AppButton>
              }
            />
            {notifications.length ? (
              <Timeline
                items={notifications.map((item) => ({
                  id: item.id,
                  title: item.title,
                  description: item.body,
                  time: formatDateTime(item.createdAt),
                  status: item.status,
                }))}
              />
            ) : (
              <EmptyState title="No notifications" description="You are up to date." compact />
            )}
          </section>
        </div>
      )}
    </section>
  );
}

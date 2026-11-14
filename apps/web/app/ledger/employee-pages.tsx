'use client';

import { classicViewHref } from './nav';
import {
  clock,
  DataTable,
  Facts,
  humanize,
  money,
  Resource,
  Section,
  shortDate,
  StatusBadge,
  useApi,
  type Column,
} from './data-view';

/**
 * The employee's own pages. Every request here returns only the signed-in person's records; the API enforces that.
 * These pages read; changes (editing a profile, checking in, raising a request) still happen in the classic views.
 */
const classic = (view: string, label: string) => (
  <a className="cl-button is-secondary" href={classicViewHref('Employee', view)}>
    {label}
  </a>
);

type Profile = {
  employeeNumber: string;
  firstName: string;
  lastName: string;
  workEmail: string;
  jobTitle: string;
  status: string;
  joinedAt: string;
  employmentType: string | null;
  personalEmail: string | null;
  phone: string | null;
  city: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  department: { name: string } | null;
  team: { name: string } | null;
  location: { name: string } | null;
};

export function ProfileView() {
  const profile = useApi<Profile>('/profile/me');
  return (
    <Resource state={profile} name="Your profile">
      {(me) => (
        <>
          <Section
            first
            id="employment-title"
            title="Employment"
            action={classic('My Profile', 'Edit in classic profile')}
          >
            <Facts
              items={[
                ['Name', `${me.firstName} ${me.lastName}`],
                ['Employee number', me.employeeNumber],
                ['Job title', me.jobTitle],
                ['Department', me.department?.name],
                ['Team', me.team?.name],
                ['Location', me.location?.name],
                ['Joined', shortDate(me.joinedAt)],
                ['Employment type', me.employmentType ? humanize(me.employmentType) : null],
                ['Status', <StatusBadge key="status" status={me.status} />],
              ]}
            />
          </Section>
          <Section id="contact-title" title="Contact">
            <Facts
              items={[
                ['Work email', me.workEmail],
                ['Personal email', me.personalEmail],
                ['Phone', me.phone],
                ['City', me.city],
                ['Emergency contact', me.emergencyContactName],
                ['Emergency phone', me.emergencyContactPhone],
              ]}
            />
          </Section>
        </>
      )}
    </Resource>
  );
}

type AttendanceRecord = {
  id: string;
  workDate: string;
  checkInAt: string | null;
  checkOutAt: string | null;
  status: string;
};

const attendanceColumns: Column<AttendanceRecord>[] = [
  { header: 'Date', rowHeader: true, cell: (row) => shortDate(row.workDate) },
  { header: 'Checked in', cell: (row) => clock(row.checkInAt) },
  { header: 'Checked out', cell: (row) => clock(row.checkOutAt) },
  { header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
];

export function AttendanceView() {
  const today = useApi<AttendanceRecord | null>('/attendance/today');
  const records = useApi<AttendanceRecord[]>('/attendance');
  return (
    <>
      <Section first id="today-title" title="Today" action={classic('Attendance', 'Check in or out in classic')}>
        {today.error ? (
          <p role="alert">Today’s attendance could not be loaded.</p>
        ) : today.data ? (
          <Facts
            items={[
              ['Checked in', clock(today.data.checkInAt)],
              ['Checked out', today.data.checkOutAt ? clock(today.data.checkOutAt) : 'Not yet'],
              ['Status', <StatusBadge key="status" status={today.data.status} />],
            ]}
          />
        ) : (
          <p>
            <strong>No record today.</strong> You have not checked in yet.
          </p>
        )}
      </Section>
      <Section id="records-title" title="Recent days">
        <Resource state={records} name="Your attendance">
          {(rows) => (
            <DataTable
              caption="Your recent attendance"
              rows={rows}
              columns={attendanceColumns}
              rowKey={(row) => row.id}
              emptyTitle="No attendance recorded"
              emptyText="Days you check in appear here."
            />
          )}
        </Resource>
      </Section>
    </>
  );
}

type Goal = { id: string; title: string; status: string; progress: number; targetDate: string | null };
type Review = {
  id: string;
  cycleName: string;
  status: string;
  rating: number | null;
  dueDate: string | null;
  managerSummary: string | null;
};

const goalColumns: Column<Goal>[] = [
  { header: 'Goal', rowHeader: true, cell: (row) => row.title },
  { header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
  { header: 'Progress', cell: (row) => `${row.progress}%` },
  { header: 'Target date', cell: (row) => shortDate(row.targetDate) },
];
const reviewColumns: Column<Review>[] = [
  { header: 'Review cycle', rowHeader: true, cell: (row) => row.cycleName },
  { header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
  { header: 'Rating', cell: (row) => (row.rating === null ? 'Not rated yet' : `${row.rating} of 5`) },
  { header: 'Due', cell: (row) => shortDate(row.dueDate) },
  { header: 'Manager summary', cell: (row) => row.managerSummary || 'None yet' },
];

export function GoalsView() {
  const goals = useApi<Goal[]>('/talent/goals?scope=mine');
  const reviews = useApi<Review[]>('/talent/reviews?scope=mine');
  return (
    <>
      <Section first id="goals-title" title="Goals" action={classic('Goals & Performance', 'Update in classic')}>
        <Resource state={goals} name="Your goals">
          {(rows) => (
            <DataTable
              caption="Your goals"
              rows={rows}
              columns={goalColumns}
              rowKey={(row) => row.id}
              emptyTitle="No goals yet"
              emptyText="Goals you or your manager set appear here."
            />
          )}
        </Resource>
      </Section>
      <Section id="reviews-title" title="Reviews">
        <Resource state={reviews} name="Your reviews">
          {(rows) => (
            <DataTable
              caption="Your performance reviews"
              rows={rows}
              columns={reviewColumns}
              rowKey={(row) => row.id}
              emptyTitle="No reviews yet"
              emptyText="Review cycles you are part of appear here."
            />
          )}
        </Resource>
      </Section>
    </>
  );
}

type Course = {
  id: string;
  title: string;
  durationMinutes: number;
  enrollments: Array<{ status: string; progress: number }>;
};

const courseColumns: Column<Course>[] = [
  { header: 'Course', rowHeader: true, cell: (row) => row.title },
  { header: 'Length', cell: (row) => `${row.durationMinutes} minutes` },
  {
    header: 'Your status',
    cell: (row) => (row.enrollments[0] ? <StatusBadge status={row.enrollments[0].status} /> : 'Not enrolled'),
  },
  { header: 'Progress', cell: (row) => (row.enrollments[0] ? `${row.enrollments[0].progress}%` : 'Not started') },
];

export function LearningView() {
  const courses = useApi<Course[]>('/talent/courses?scope=mine');
  return (
    <Section
      first
      id="courses-title"
      title="Courses"
      action={classic('Analytics & Learning', 'Enrol or continue in classic')}
    >
      <Resource state={courses} name="Your courses">
        {(rows) => (
          <DataTable
            caption="Courses available to you"
            rows={rows}
            columns={courseColumns}
            rowKey={(row) => row.id}
            emptyTitle="No courses"
            emptyText="Published courses appear here."
          />
        )}
      </Resource>
    </Section>
  );
}

type Payslip = {
  id: string;
  basePay: string;
  allowances: string;
  deductions: string;
  netPay: string;
  status: string;
  run: { periodStart: string; periodEnd: string; payDate: string; currency: string };
};
type DocumentRow = { id: string; title: string; category: string; createdAt: string };

const payslipColumns: Column<Payslip>[] = [
  {
    header: 'Pay period',
    rowHeader: true,
    cell: (row) => `${shortDate(row.run.periodStart)} to ${shortDate(row.run.periodEnd)}`,
  },
  { header: 'Pay date', cell: (row) => shortDate(row.run.payDate) },
  { header: 'Gross', cell: (row) => money(Number(row.basePay) + Number(row.allowances), row.run.currency) },
  { header: 'Deductions', cell: (row) => money(row.deductions, row.run.currency) },
  { header: 'Net pay', cell: (row) => <strong>{money(row.netPay, row.run.currency)}</strong> },
  { header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
];
const documentColumns: Column<DocumentRow>[] = [
  { header: 'Document', rowHeader: true, cell: (row) => row.title },
  { header: 'Category', cell: (row) => humanize(row.category) },
  { header: 'Added', cell: (row) => shortDate(row.createdAt) },
];

export function PayView() {
  const payslips = useApi<Payslip[]>('/payroll/me');
  const documents = useApi<DocumentRow[]>('/documents?scope=mine');
  return (
    <>
      <Section first id="payslips-title" title="Payslips">
        <Resource state={payslips} name="Your payslips">
          {(rows) => (
            <DataTable
              caption="Your payslips"
              rows={rows}
              columns={payslipColumns}
              rowKey={(row) => row.id}
              emptyTitle="No payslips yet"
              emptyText="A payslip appears here after each approved payroll run."
            />
          )}
        </Resource>
      </Section>
      <Section
        id="documents-title"
        title="Documents"
        action={classic('Payroll & Documents', 'Upload or download in classic')}
      >
        <Resource state={documents} name="Your documents">
          {(rows) => (
            <DataTable
              caption="Your documents"
              rows={rows}
              columns={documentColumns}
              rowKey={(row) => row.id}
              emptyTitle="No documents"
              emptyText="Documents shared with you or uploaded by you appear here."
            />
          )}
        </Resource>
      </Section>
    </>
  );
}

type ServiceRequest = {
  id: string;
  subject: string;
  category: string;
  priority: string;
  status: string;
  createdAt: string;
};
type Notification = { id: string; title: string; body: string; readAt: string | null; createdAt: string };

const requestColumns: Column<ServiceRequest>[] = [
  { header: 'Request', rowHeader: true, cell: (row) => row.subject },
  { header: 'Category', cell: (row) => row.category },
  { header: 'Priority', cell: (row) => humanize(row.priority) },
  { header: 'Status', cell: (row) => <StatusBadge status={row.status} /> },
  { header: 'Raised', cell: (row) => shortDate(row.createdAt) },
];
const notificationColumns: Column<Notification>[] = [
  { header: 'Notification', rowHeader: true, cell: (row) => row.title },
  { header: 'Details', cell: (row) => row.body },
  { header: 'Received', cell: (row) => shortDate(row.createdAt) },
  { header: 'Read', cell: (row) => (row.readAt ? 'Read' : 'Unread') },
];

export function RequestsView() {
  const requests = useApi<ServiceRequest[]>('/service-requests?scope=mine');
  const notifications = useApi<Notification[]>('/notifications');
  return (
    <>
      <Section
        first
        id="requests-title"
        title="Your requests"
        action={classic('Requests & Activity', 'Raise a request in classic')}
      >
        <Resource state={requests} name="Your requests">
          {(rows) => (
            <DataTable
              caption="Your service requests"
              rows={rows}
              columns={requestColumns}
              rowKey={(row) => row.id}
              emptyTitle="No requests"
              emptyText="Requests you raise with People Operations appear here."
            />
          )}
        </Resource>
      </Section>
      <Section id="notifications-title" title="Notifications">
        <Resource state={notifications} name="Your notifications">
          {(rows) => (
            <DataTable
              caption="Your notifications"
              rows={rows}
              columns={notificationColumns}
              rowKey={(row) => row.id}
              emptyTitle="No notifications"
              emptyText="Updates about your requests and tasks appear here."
            />
          )}
        </Resource>
      </Section>
    </>
  );
}

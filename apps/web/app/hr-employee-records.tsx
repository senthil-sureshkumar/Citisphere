'use client';

import { formatDate } from './features/shared/format';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFileUrl, apiGet } from './api';
import {
  AppButton,
  DataTable,
  EmptyState,
  ErrorState,
  LoadingState,
  ProgressDisplay,
  SectionHeader,
  StatusBadge,
  Tabs,
  formatStatus,
} from './ui-foundation';

type Attendance = {
  id: string;
  workDate: string;
  checkInAt: string;
  checkOutAt?: string | null;
  status: string;
  employee: { id: string };
};
type Leave = {
  id: string;
  startDate: string;
  endDate: string;
  days: string;
  status: string;
  policy: { name: string };
  employee: { id: string };
};
type Goal = {
  id: string;
  title: string;
  progress: number;
  status: string;
  targetDate: string;
  employee: { id: string };
};
type Review = {
  id: string;
  cycleName: string;
  status: string;
  dueDate: string;
  rating?: number | null;
  employee: { id: string };
};
type Document = {
  id: string;
  title: string;
  category: string;
  fileName: string;
  createdAt: string;
  employee: { id: string };
};

function date(value: string) {
  return formatDate(value);
}

function duration(checkInAt: string, checkOutAt?: string | null) {
  if (!checkOutAt) return 'In progress';
  const minutes = Math.max(0, Math.round((new Date(checkOutAt).getTime() - new Date(checkInAt).getTime()) / 60_000));
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export function HrEmployeeRecords({ employeeId, employeeName }: { employeeId: string; employeeName: string }) {
  const [active, setActive] = useState<'attendance' | 'leave' | 'performance' | 'documents'>('attendance');
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [leave, setLeave] = useState<Leave[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [attendanceRows, leaveRows, goalRows, reviewRows, documentRows] = await Promise.all([
        apiGet<Attendance[]>('/attendance/team'),
        apiGet<Leave[]>('/leave/requests'),
        apiGet<Goal[]>('/talent/goals'),
        apiGet<Review[]>('/talent/reviews'),
        apiGet<Document[]>('/documents'),
      ]);
      setAttendance(attendanceRows.filter((row) => row.employee.id === employeeId));
      setLeave(leaveRows.filter((row) => row.employee.id === employeeId));
      setGoals(goalRows.filter((row) => row.employee.id === employeeId));
      setReviews(reviewRows.filter((row) => row.employee.id === employeeId));
      setDocuments(documentRows.filter((row) => row.employee.id === employeeId));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to load related employee records');
    } finally {
      setLoading(false);
    }
  }, [employeeId]);

  useEffect(() => {
    void load();
  }, [load]);

  const averageProgress = useMemo(
    () => (goals.length ? Math.round(goals.reduce((sum, goal) => sum + goal.progress, 0) / goals.length) : 0),
    [goals],
  );

  return (
    <section className="hr-employee-records">
      <SectionHeader
        title="Related employee records"
        description={`Authorized operational context for ${employeeName}. Detailed actions remain in their owning HR workflows.`}
      />
      <Tabs
        label="Employee record sections"
        value={active}
        onChange={setActive}
        tabs={[
          { value: 'attendance', label: 'Attendance' },
          { value: 'leave', label: 'Leave' },
          { value: 'performance', label: 'Performance' },
          { value: 'documents', label: 'Documents' },
        ]}
      />
      {loading ? (
        <LoadingState compact title="Loading related records" description="Reading permitted HR data." />
      ) : error ? (
        <ErrorState
          compact
          title="Related records unavailable"
          description={error}
          action={<AppButton onClick={() => void load()}>Try again</AppButton>}
        />
      ) : active === 'attendance' ? (
        attendance.length ? (
          <DataTable label={`${employeeName} attendance`}>
            <table>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Check in</th>
                  <th>Check out</th>
                  <th>Worked</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {attendance.slice(0, 8).map((row) => (
                  <tr key={row.id}>
                    <td>{date(row.workDate)}</td>
                    <td>{new Date(row.checkInAt).toLocaleTimeString()}</td>
                    <td>{row.checkOutAt ? new Date(row.checkOutAt).toLocaleTimeString() : 'In progress'}</td>
                    <td>{duration(row.checkInAt, row.checkOutAt)}</td>
                    <td>
                      <StatusBadge status={row.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </DataTable>
        ) : (
          <EmptyState
            compact
            title="No attendance records"
            description="No attendance entries are available in the current team range."
          />
        )
      ) : active === 'leave' ? (
        leave.length ? (
          <DataTable label={`${employeeName} leave`}>
            <table>
              <thead>
                <tr>
                  <th>Policy</th>
                  <th>Dates</th>
                  <th>Days</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {leave.slice(0, 8).map((row) => (
                  <tr key={row.id}>
                    <td>{row.policy.name}</td>
                    <td>
                      {date(row.startDate)} – {date(row.endDate)}
                    </td>
                    <td>{row.days}</td>
                    <td>
                      <StatusBadge status={row.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </DataTable>
        ) : (
          <EmptyState
            compact
            title="No leave requests"
            description="This employee has no leave requests in the authorized record set."
          />
        )
      ) : active === 'performance' ? (
        goals.length || reviews.length ? (
          <div className="hr-performance-context">
            <ProgressDisplay
              value={averageProgress}
              label="Average goal progress"
              detail={`${goals.length} recorded goals`}
            />
            <DataTable label={`${employeeName} performance reviews`}>
              <table>
                <thead>
                  <tr>
                    <th>Cycle</th>
                    <th>Due</th>
                    <th>Rating</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {reviews.slice(0, 8).map((row) => (
                    <tr key={row.id}>
                      <td>{row.cycleName}</td>
                      <td>{date(row.dueDate)}</td>
                      <td>{row.rating ?? 'Not rated'}</td>
                      <td>
                        <StatusBadge status={row.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </DataTable>
          </div>
        ) : (
          <EmptyState
            compact
            title="No performance records"
            description="No goals or reviews have been recorded for this employee."
          />
        )
      ) : documents.length ? (
        <DataTable label={`${employeeName} documents`}>
          <table>
            <thead>
              <tr>
                <th>Document</th>
                <th>Category</th>
                <th>Uploaded</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {documents.slice(0, 8).map((row) => (
                <tr key={row.id}>
                  <td>
                    <b>{row.title}</b>
                    <small>{row.fileName}</small>
                  </td>
                  <td>{formatStatus(row.category)}</td>
                  <td>{date(row.createdAt)}</td>
                  <td>
                    <a className="ui-button ui-button-ghost" href={apiFileUrl(`/documents/${row.id}/content`)}>
                      Open
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </DataTable>
      ) : (
        <EmptyState
          compact
          title="No employee documents"
          description="No authorized documents are available for this employee."
        />
      )}
    </section>
  );
}

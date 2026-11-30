'use client';

import { useMemo, useState } from 'react';
import { GraduationCap } from 'lucide-react';
import {
  AppButton,
  DataTable,
  EmptyState,
  ErrorState,
  FeedbackSurface,
  LoadingState,
  PageHeader,
  StatCard,
  StatusBadge,
  Tabs,
} from '../../ui-foundation';
import { DialogForm } from '../shared/dialog-form';
import { CourseDrawer } from './course-drawer';
import { CourseFields } from './course-form-fields';
import { COURSE_STATUSES, type CourseStatus } from './types';
import { useLearning } from './use-learning';
import './learning.css';

type Filter = 'ALL' | CourseStatus;

export function LearningPage() {
  const data = useLearning();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState('');

  const counts = useMemo(
    () =>
      ({
        ALL: data.courses.length,
        ...Object.fromEntries(
          COURSE_STATUSES.map((status) => [status, data.courses.filter((c) => c.status === status).length]),
        ),
      }) as Record<Filter, number>,
    [data.courses],
  );
  const rows = data.courses.filter((course) => filter === 'ALL' || course.status === filter);
  const open = data.courses.find((course) => course.id === openId) ?? null;

  if (data.loading && !data.courses.length) return <LoadingState title="Loading learning administration" />;
  if (data.error && !data.courses.length)
    return (
      <ErrorState
        title="Learning administration could not be loaded"
        description={data.error}
        action={<AppButton onClick={() => void data.reload()}>Try again</AppButton>}
      />
    );
  return (
    <section className="page-surface learning-page">
      <PageHeader
        eyebrow="Learning administration"
        title="Courses and enrollment"
        description="Maintain the course catalog, then enroll employees without changing self-enrollment."
        action={
          <AppButton onClick={() => setCreating(true)}>
            <GraduationCap size={16} /> New course
          </AppButton>
        }
      />
      <FeedbackSurface message={notice} tone="success" />
      <FeedbackSurface message={data.error} tone="error" />
      <div className="ui-stat-grid">
        <StatCard label="Published" value={counts.PUBLISHED} tone="success" />
        <StatCard label="Drafts" value={counts.DRAFT} tone="warning" />
        <StatCard label="Archived" value={counts.ARCHIVED} />
      </div>
      <Tabs
        label="Course status"
        value={filter}
        onChange={setFilter}
        tabs={[
          { value: 'ALL', label: 'All courses', count: counts.ALL },
          { value: 'PUBLISHED', label: 'Published', count: counts.PUBLISHED },
          { value: 'DRAFT', label: 'Draft', count: counts.DRAFT },
          { value: 'ARCHIVED', label: 'Archived', count: counts.ARCHIVED },
        ]}
      />
      <DataTable
        label="Courses"
        empty={
          rows.length ? undefined : (
            <EmptyState title="No courses in this view" description="Create a course to start the catalog." compact />
          )
        }
      >
        <table>
          <thead>
            <tr>
              <th>Course</th>
              <th>Duration</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((course) => (
              <tr
                key={course.id}
                className="is-clickable"
                tabIndex={0}
                onClick={() => setOpenId(course.id)}
                onKeyDown={(event) => event.key === 'Enter' && setOpenId(course.id)}
              >
                <td>
                  <strong>{course.title}</strong>
                  <small>
                    {course.description.slice(0, 90)}
                    {course.description.length > 90 ? '…' : ''}
                  </small>
                </td>
                <td>{course.durationMinutes} min</td>
                <td>
                  <StatusBadge status={course.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </DataTable>
      <CourseDrawer
        course={open}
        people={data.people}
        onClose={() => setOpenId(null)}
        onSave={data.updateCourse}
        onEnroll={data.enroll}
      />
      {creating && (
        <DialogForm
          title="New course"
          description="Add a course to the catalog."
          submitLabel="Create course"
          onClose={() => setCreating(false)}
          onSubmit={async (fields) => {
            await data.createCourse(fields);
            setNotice('Course created.');
          }}
        >
          <CourseFields />
        </DialogForm>
      )}
    </section>
  );
}

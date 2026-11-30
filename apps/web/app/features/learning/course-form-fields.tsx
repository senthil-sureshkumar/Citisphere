'use client';

import { COURSE_STATUSES, type Course } from './types';

export function CourseFields({ course }: { course?: Course }) {
  return (
    <>
      <label className="full">
        Course title
        <input name="title" defaultValue={course?.title} required />
      </label>
      <label>
        Duration in minutes
        <input
          name="durationMinutes"
          type="number"
          min="5"
          max="10000"
          defaultValue={course?.durationMinutes}
          required
        />
      </label>
      <label>
        Status
        <select name="status" defaultValue={course?.status ?? 'PUBLISHED'}>
          {COURSE_STATUSES.map((value) => (
            <option key={value} value={value}>
              {value.charAt(0) + value.slice(1).toLowerCase()}
            </option>
          ))}
        </select>
      </label>
      <label className="full">
        Description
        <textarea name="description" defaultValue={course?.description} maxLength={2000} required />
      </label>
    </>
  );
}

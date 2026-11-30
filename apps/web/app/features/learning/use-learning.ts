'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiGet, apiRequest } from '../../api';
import type { Course, Person } from './types';

type Fields = Record<string, FormDataEntryValue>;
const withDuration = (data: Fields) => ({ ...data, durationMinutes: Number(data.durationMinutes) });

export function useLearning() {
  const [people, setPeople] = useState<Person[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, c] = await Promise.all([apiGet<Person[]>('/people'), apiGet<Course[]>('/talent/courses')]);
      setPeople(p);
      setCourses(c);
      setError('');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to load learning administration');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const createCourse = useCallback(
    async (data: Fields) => {
      await apiRequest('/talent/courses', { method: 'POST', body: JSON.stringify(withDuration(data)) });
      await load();
    },
    [load],
  );
  const updateCourse = useCallback(
    async (courseId: string, data: Fields) => {
      await apiRequest(`/talent/courses/${courseId}`, { method: 'PATCH', body: JSON.stringify(withDuration(data)) });
      await load();
    },
    [load],
  );
  const enroll = useCallback(
    async (courseId: string, employeeId: string) => {
      await apiRequest('/talent/enrollments', { method: 'POST', body: JSON.stringify({ courseId, employeeId }) });
      await load();
    },
    [load],
  );

  return { people, courses, loading, error, reload: load, createCourse, updateCourse, enroll };
}

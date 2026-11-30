'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiGet, apiRequest } from '../../api';
import type { Application, Department, Job, OnboardingTemplate, Person } from './types';

export type HireResult = {
  employee: { firstName: string; lastName: string; employeeNumber: string };
  invitation: { email: string };
};

export function useRecruitment() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [templates, setTemplates] = useState<OnboardingTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [j, a, d, p, t] = await Promise.all([
        apiGet<Job[]>('/recruitment/jobs'),
        apiGet<Application[]>('/recruitment/applications'),
        apiGet<Department[]>('/organization/departments'),
        apiGet<Person[]>('/people'),
        apiGet<OnboardingTemplate[]>('/lifecycle/templates'),
      ]);
      setJobs(j);
      setApplications(a);
      setDepartments(d);
      setPeople(p);
      setTemplates(t.filter((item) => item.type === 'ONBOARDING' && item.active));
      setError('');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to load recruitment');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const move = useCallback(
    async (id: string, stage: string) => {
      await apiRequest(`/recruitment/applications/${id}/stage`, { method: 'PATCH', body: JSON.stringify({ stage }) });
      await load();
    },
    [load],
  );

  const hire = useCallback(
    async (id: string, fields: Record<string, FormDataEntryValue>) => {
      const body = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== ''));
      const result = await apiRequest<HireResult>(`/recruitment/applications/${id}/convert`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
      await load();
      return result;
    },
    [load],
  );

  return { jobs, applications, departments, people, templates, loading, error, reload: load, move, hire };
}

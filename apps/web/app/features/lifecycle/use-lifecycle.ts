'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiGet, apiRequest } from '../../api';
import type { LifecyclePerson, LifecycleType, Plan, Template } from './types';

type Fields = Record<string, FormDataEntryValue>;

function parseTasks(text: string) {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, index) => {
      const match = line.match(/^(-?\d+)\s*\|\s*(.+)$/);
      return { offsetDays: match ? Number(match[1]) : index, title: match ? match[2] : line };
    });
}

export function useLifecycle(type: LifecycleType) {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [templates, setTemplates] = useState<Template[]>([]);
  const [people, setPeople] = useState<LifecyclePerson[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, t, e] = await Promise.all([
        apiGet<Plan[]>('/lifecycle/plans'),
        apiGet<Template[]>('/lifecycle/templates'),
        apiGet<LifecyclePerson[]>('/people'),
      ]);
      setPlans(p);
      setTemplates(t);
      setPeople(e);
      setError('');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to load lifecycle operations');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const toggleTask = useCallback(
    async (taskId: string, status: string) => {
      await apiRequest(`/lifecycle/tasks/${taskId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: status === 'COMPLETE' ? 'IN_PROGRESS' : 'COMPLETE' }),
      });
      await load();
    },
    [load],
  );

  const createPlan = useCallback(
    async (fields: Fields) => {
      const body = Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== ''));
      await apiRequest('/lifecycle/plans', { method: 'POST', body: JSON.stringify({ ...body, type }) });
      await load();
    },
    [load, type],
  );

  const createTemplate = useCallback(
    async (fields: Fields) => {
      await apiRequest('/lifecycle/templates', {
        method: 'POST',
        body: JSON.stringify({
          code: fields.code,
          name: fields.name,
          type: fields.type,
          tasks: parseTasks(String(fields.tasks ?? '')),
        }),
      });
      await load();
    },
    [load],
  );

  const setTemplateActive = useCallback(
    async (template: Template) => {
      await apiRequest(`/lifecycle/templates/${template.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !template.active }),
      });
      await load();
    },
    [load],
  );

  const removeTemplate = useCallback(
    async (template: Template) => {
      await apiRequest(`/lifecycle/templates/${template.id}`, { method: 'DELETE' });
      await load();
    },
    [load],
  );

  return {
    plans: plans.filter((plan) => plan.type === type),
    templates: templates.filter((template) => template.type === type),
    people,
    loading,
    error,
    reload: load,
    toggleTask,
    createPlan,
    createTemplate,
    setTemplateActive,
    removeTemplate,
  };
}

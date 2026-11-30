'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiGet, apiRequest } from '../../api';
import type { DeductionPreview, PayrollRole, PayrollRun, Person, RunInput } from './types';

const errorText = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

export function usePayrollRuns(role: PayrollRole) {
  const [runs, setRuns] = useState<PayrollRun[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      // Only HR prepares runs and needs the directory; an Executive approves from run totals.
      const [nextRuns, nextPeople] = await Promise.all([
        apiGet<PayrollRun[]>('/payroll/runs'),
        role === 'HR' ? apiGet<Person[]>('/people') : Promise.resolve([] as Person[]),
      ]);
      setRuns(nextRuns);
      setPeople(nextPeople);
      setError('');
    } catch (failure) {
      setError(errorText(failure, 'Unable to load payroll records'));
    } finally {
      setLoading(false);
    }
  }, [role]);

  useEffect(() => {
    void load();
  }, [load]);

  const advance = useCallback(
    async (run: PayrollRun, status: string) => {
      await apiRequest(`/payroll/runs/${run.id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await load();
    },
    [load],
  );

  const create = useCallback(
    async (input: RunInput) => {
      const { employeeId, periodStart, periodEnd, payDate, ...line } = input;
      await apiRequest('/payroll/runs', {
        method: 'POST',
        body: JSON.stringify({ periodStart, periodEnd, payDate, currency: 'INR', items: [{ employeeId, ...line }] }),
      });
      await load();
    },
    [load],
  );

  const preview = useCallback(
    (input: Pick<RunInput, 'basePay' | 'hra' | 'specialAllowance' | 'bonus' | 'lossOfPay'>) =>
      apiRequest<DeductionPreview>('/payroll/estimate', { method: 'POST', body: JSON.stringify(input) }),
    [],
  );

  return { runs, people, loading, error, reload: load, advance, create, preview };
}

export function useRunDetail(runId: string | null, enabled: boolean) {
  const [run, setRun] = useState<PayrollRun | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!runId || !enabled) {
      setRun(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError('');
    apiGet<PayrollRun>(`/payroll/runs/${runId}`)
      .then((result) => !cancelled && setRun(result))
      .catch((failure) => !cancelled && setError(errorText(failure, 'Unable to load this run')))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [runId, enabled]);
  return { run, loading, error };
}

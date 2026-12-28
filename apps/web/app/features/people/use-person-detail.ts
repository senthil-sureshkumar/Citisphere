'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiGet, apiRequest } from '../../api';
import type { Person } from '../shared/admin-types';

type Raw = Record<string, FormDataEntryValue>;

export function usePersonDetail(personId: string | null, onChanged: () => Promise<void>) {
  const [person, setPerson] = useState<Person | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    if (!personId) return;
    setPerson(await apiGet<Person>(`/people/${personId}`));
  }, [personId]);

  useEffect(() => {
    if (!personId) {
      setPerson(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setError('');
    apiGet<Person>(`/people/${personId}`)
      .then((result) => !cancelled && setPerson(result))
      .catch(
        (failure) =>
          !cancelled && setError(failure instanceof Error ? failure.message : 'Unable to open employee record'),
      )
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [personId]);

  const saveEmployment = useCallback(
    async (raw: Raw) => {
      await apiRequest(`/people/${personId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...raw,
          departmentId: raw.departmentId || null,
          managerId: raw.managerId || null,
          locationId: raw.locationId || null,
          teamId: raw.teamId || null,
          effectiveAt: new Date(String(raw.effectiveAt)).toISOString(),
        }),
      });
      await Promise.all([refresh(), onChanged()]);
    },
    [personId, refresh, onChanged],
  );

  const saveContact = useCallback(
    async (raw: Raw) => {
      await apiRequest(`/people/${personId}/contact`, {
        method: 'PUT',
        body: JSON.stringify({ ...raw, personalEmail: raw.personalEmail || null }),
      });
      await refresh();
    },
    [personId, refresh],
  );

  const saveStatutory = useCallback(
    async (raw: Raw) => {
      await apiRequest(`/people/${personId}/statutory`, {
        method: 'PUT',
        body: JSON.stringify({
          ...raw,
          probationEndDate: raw.probationEndDate || null,
          // These boxes always open empty (stored values are masked), so blank means "keep what is
          // stored". Sending null would erase it.
          panNumber: raw.panNumber || undefined,
          uanNumber: raw.uanNumber || undefined,
          esicNumber: raw.esicNumber || undefined,
          bankAccountLast4: raw.bankAccountLast4 || null,
          bankIfsc: raw.bankIfsc || undefined,
        }),
      });
      await refresh();
    },
    [personId, refresh],
  );

  return { person, loading, error, saveEmployment, saveContact, saveStatutory };
}

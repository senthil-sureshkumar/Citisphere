'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiGet, apiRequest } from '../../api';
import type { Fields, Pulse, PulseAnalytics } from './types';

export function useEngagement() {
  const [pulses, setPulses] = useState<Pulse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      setPulses(await apiGet<Pulse[]>('/engagement/pulses'));
      setError('');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to load engagement pulses');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const create = useCallback(
    async (data: Fields) => {
      await apiRequest('/engagement/pulses', {
        method: 'POST',
        body: JSON.stringify({
          ...data,
          minimumResponses: Number(data.minimumResponses),
          // The pickers give local time with no zone. Send the exact instant the person meant.
          opensAt: new Date(String(data.opensAt)).toISOString(),
          closesAt: new Date(String(data.closesAt)).toISOString(),
        }),
      });
      await load();
    },
    [load],
  );
  const setStatus = useCallback(
    async (id: string, status: string) => {
      await apiRequest(`/engagement/pulses/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
      await load();
    },
    [load],
  );
  const respond = useCallback(
    async (id: string, data: Fields) => {
      await apiRequest(`/engagement/pulses/${id}/respond`, {
        method: 'POST',
        body: JSON.stringify({ ...data, score: Number(data.score) }),
      });
      await load();
    },
    [load],
  );
  const analytics = useCallback((id: string) => apiGet<PulseAnalytics>(`/engagement/pulses/${id}/analytics`), []);

  return { pulses, loading, error, reload: load, create, setStatus, respond, analytics };
}

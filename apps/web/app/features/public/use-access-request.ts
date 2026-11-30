'use client';

import { useCallback, useState } from 'react';
import { api } from '../../api';

export type AccessRequestInput = {
  fullName: string;
  workEmail: string;
  companyName: string;
  companySize: string;
  planInterest?: string;
  message?: string;
  /** Honeypot; real visitors never fill it. */
  website?: string;
};

export function useAccessRequest() {
  const [status, setStatus] = useState<'idle' | 'sending' | 'sent'>('idle');
  const [error, setError] = useState('');

  const submit = useCallback(async (input: AccessRequestInput) => {
    setStatus('sending');
    setError('');
    try {
      await api('/access-requests', { method: 'POST', body: JSON.stringify(input) });
      setStatus('sent');
    } catch (failure) {
      setStatus('idle');
      setError(failure instanceof Error ? failure.message : 'Could not send your request. Please try again.');
    }
  }, []);

  const reset = useCallback(() => {
    setStatus('idle');
    setError('');
  }, []);

  return { status, error, submit, reset };
}

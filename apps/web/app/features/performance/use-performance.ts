'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiGet, apiRequest } from '../../api';
import { NEXT_REVIEW_STATUS, type Goal, type Person, type Review } from './types';

type Fields = Record<string, FormDataEntryValue>;

export function usePerformance() {
  const [people, setPeople] = useState<Person[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, g, r] = await Promise.all([
        apiGet<Person[]>('/people'),
        apiGet<Goal[]>('/talent/goals'),
        apiGet<Review[]>('/talent/reviews'),
      ]);
      setPeople(p);
      setGoals(g);
      setReviews(r);
      setError('');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to load performance administration');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const createReview = useCallback(
    async (data: Fields) => {
      await apiRequest('/talent/reviews', {
        method: 'POST',
        body: JSON.stringify({ employeeId: data.employeeId, cycleName: data.cycleName, dueDate: data.dueDate }),
      });
      await load();
    },
    [load],
  );
  const createGoal = useCallback(
    async (data: Fields) => {
      await apiRequest('/talent/goals', { method: 'POST', body: JSON.stringify(data) });
      await load();
    },
    [load],
  );
  const updateGoalProgress = useCallback(
    async (goalId: string, progress: number) => {
      await apiRequest(`/talent/goals/${goalId}`, { method: 'PATCH', body: JSON.stringify({ progress }) });
      await load();
    },
    [load],
  );
  const advanceReview = useCallback(
    async (review: Review, data: Fields) => {
      const status = NEXT_REVIEW_STATUS[review.status];
      if (!status) return;
      const summary = String(data.summary ?? '').trim();
      await apiRequest(`/talent/reviews/${review.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          ...(summary ? { summary } : {}),
          ...(status === 'COMPLETE' ? { rating: Number(data.rating || 0) } : {}),
        }),
      });
      await load();
    },
    [load],
  );

  return {
    people,
    goals,
    reviews,
    loading,
    error,
    reload: load,
    createReview,
    createGoal,
    updateGoalProgress,
    advanceReview,
  };
}

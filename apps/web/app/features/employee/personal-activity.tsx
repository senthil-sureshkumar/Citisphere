'use client';

import { useCallback, useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { apiGet } from '../../api';
import { AppButton, EmptyState, ErrorState, LoadingState, PageHeader, Timeline } from '../../ui-foundation';
import { formatDateTime } from '../shared/format';

type Activity = {
  id: string;
  type: string;
  title: string;
  description: string;
  status?: string;
  occurredAt: string;
  href?: string;
};

export function PersonalActivityPage({ onOpen }: { onOpen?: (route: string) => void }) {
  const [rows, setRows] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [visible, setVisible] = useState(15);
  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      setRows(await apiGet<Activity[]>('/activity/me'));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load personal activity');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => void load(), [load]);
  if (loading) return <LoadingState title="Loading your personal activity" />;
  if (error)
    return (
      <section className="page-surface">
        <ErrorState
          title="Activity could not be loaded"
          description={error}
          action={<AppButton onClick={() => void load()}>Try again</AppButton>}
        />
      </section>
    );
  return (
    <section className="page-surface personal-activity-page">
      <PageHeader
        eyebrow="Self-scoped history"
        title="Activity"
        description="A bounded timeline of your attendance, leave, goals, documents, requests and account actions. Privileged audit metadata is never included."
        action={
          <AppButton variant="secondary" onClick={() => void load()}>
            Refresh
          </AppButton>
        }
      />
      {rows.length ? (
        <div className="personal-activity-layout">
          <Timeline
            items={rows.slice(0, visible).map((item) => ({
              id: item.id,
              title: item.title,
              description: `${item.type.toLowerCase().replaceAll('_', ' ')} · ${item.description}`,
              time: formatDateTime(item.occurredAt),
              status: item.status,
            }))}
          />
          {rows.length > visible && (
            <AppButton variant="secondary" onClick={() => setVisible((count) => count + 15)}>
              Show more ({rows.length - visible} older)
            </AppButton>
          )}
          <div className="personal-activity-links">
            {rows
              .filter((item) => item.href)
              .slice(0, 6)
              .map((item) => (
                <AppButton key={`open-${item.id}`} variant="ghost" onClick={() => onOpen?.(item.href!)}>
                  {item.title}
                </AppButton>
              ))}
          </div>
        </div>
      ) : (
        <EmptyState
          title="No personal activity yet"
          description="Your recorded actions and workflow updates will appear here."
          action={<History size={22} />}
        />
      )}
    </section>
  );
}

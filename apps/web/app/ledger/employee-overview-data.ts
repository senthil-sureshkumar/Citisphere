import { apiGet, type ApiDashboard } from '../api';
import type { Loaded } from './hr-overview-data';
import { loadOrganizationName } from './organization';

export type Personal = NonNullable<ApiDashboard['personal']>;

export type EmployeeOverview = {
  personal: Loaded<Personal>;
  /** Unread notifications; failed when they could not be loaded, so an unknown count is never shown as zero. */
  unread: Loaded<number>;
  firstName: string | null;
  organizationName: string | null;
};

async function settle<T>(request: Promise<T>): Promise<Loaded<T>> {
  try {
    return { status: 'ready', value: await request };
  } catch (error) {
    return { status: 'failed', message: error instanceof Error ? error.message : 'Request failed' };
  }
}

/** Everything the employee overview shows. Each part reports its own failure. */
export async function loadEmployeeOverview(): Promise<EmployeeOverview> {
  const [dashboard, notifications, me, organizationName] = await Promise.all([
    settle(apiGet<ApiDashboard>('/dashboard')),
    settle(apiGet<Array<{ readAt: string | null }>>('/notifications')),
    settle(apiGet<{ employee: { firstName: string } }>('/me')),
    loadOrganizationName(),
  ]);
  const personal: Loaded<Personal> =
    dashboard.status === 'ready'
      ? dashboard.value.personal
        ? { status: 'ready', value: dashboard.value.personal }
        : { status: 'failed', message: 'No personal summary was returned.' }
      : dashboard;
  return {
    personal,
    unread:
      notifications.status === 'ready'
        ? { status: 'ready', value: notifications.value.filter((row) => row.readAt === null).length }
        : notifications,
    firstName: me.status === 'ready' ? (me.value.employee?.firstName ?? null) : null,
    organizationName,
  };
}

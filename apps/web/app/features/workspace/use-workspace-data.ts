'use client';

import { useCallback, useEffect, useState } from 'react';
import { ApiDashboard, apiGet } from '../../api';
import type { ApiSession } from '../../api';
import type { RoleName } from '../../workspace-role';

export function useWorkspaceData({
  apiSession,
  role,
  setLiveIdentity,
  setBranding,
}: {
  apiSession: ApiSession;
  role: RoleName;
  setLiveIdentity: (value: { firstName: string; lastName: string; jobTitle: string } | null) => void;
  setBranding: (value: { name: string; primaryColor: string }) => void;
}) {
  const [apiDashboard, setApiDashboard] = useState<ApiDashboard | null>(null);
  const [apiUnread, setApiUnread] = useState<number | null>(null);
  const [apiState, setApiState] = useState<'loading' | 'connected' | 'failed'>('loading');

  // Notifications, the signed-in person and the branding only decorate the workspace. When one of them cannot be
  // loaded the workspace still opens, says which part is unavailable and offers a retry. A 401 still ends the
  // session in the API client, so an expired sign-in returns to sign-in as before.
  const [unavailable, setUnavailable] = useState<string[]>([]);
  const loadSecondary = useCallback(
    async (isCurrent: () => boolean) => {
      const [notifications, me, brand] = await Promise.allSettled([
        apiGet<Array<{ readAt: string | null }>>('/notifications', apiSession.accessToken),
        apiGet<{ employee: { firstName: string; lastName: string; jobTitle: string } | null }>(
          '/me',
          apiSession.accessToken,
        ),
        apiGet<{ name: string; primaryColor: string }>('/organization/branding', apiSession.accessToken),
      ]);
      if (!isCurrent()) return;
      const missing: string[] = [];
      if (notifications.status === 'fulfilled') setApiUnread(notifications.value.filter((item) => !item.readAt).length);
      else {
        setApiUnread(null);
        missing.push('Notifications');
      }
      if (me.status === 'fulfilled') setLiveIdentity(me.value.employee);
      else missing.push('Your profile');
      if (brand.status === 'fulfilled') setBranding(brand.value);
      else missing.push('Company branding');
      setUnavailable(missing);
    },
    [apiSession.accessToken, setBranding, setLiveIdentity],
  );
  useEffect(() => {
    let active = true;
    setApiState('loading');
    void loadSecondary(() => active);
    apiGet<ApiDashboard>(`/dashboard?workspace=${role.toUpperCase()}`, apiSession.accessToken)
      .then((dashboard) => {
        if (!active) return;
        setApiDashboard(dashboard);
        setApiState('connected');
      })
      .catch(() => {
        if (active) setApiState('failed');
      });
    return () => {
      active = false;
    };
  }, [apiSession, role, loadSecondary]);
  return { apiDashboard, setApiDashboard, apiUnread, apiState, setApiState, unavailable, loadSecondary };
}

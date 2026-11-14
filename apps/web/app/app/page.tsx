'use client';

import { EmployeeDashboard } from '../ledger/employee-dashboard';
import { ExecutiveDashboard } from '../ledger/executive-dashboard';
import { HrDashboard } from '../ledger/hr-dashboard';
import { primaryRole, useRestoredSession } from '../ledger/session';

/** Each role lands on its own overview. What each may read is still decided by the API. */
export default function AppHome() {
  const session = useRestoredSession();
  const role = session ? primaryRole(session) : null;
  if (role === 'HR') return <HrDashboard />;
  if (role === 'Executive') return <ExecutiveDashboard />;
  if (role === 'Employee') return <EmployeeDashboard />;
  return null;
}

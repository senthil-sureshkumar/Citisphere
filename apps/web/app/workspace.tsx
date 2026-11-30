'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Bell, Menu, RefreshCw, Search, ShieldAlert } from 'lucide-react';
import { ApiDashboard, ApiSession, apiGet, apiRequest, clearStoredSession } from './api';

import { routeForView, viewFromRoute } from './feature-registry';
import { RoleOverview } from './role-overview';

import { WorkspaceSidebar } from './workspace-sidebar';
import { RecruitmentDemandPage, WorkspaceSectionTabs } from './workspace-sections';
import { AuditLogsPage } from './audit-logs';

import { PersonalSpace } from './features/home/personal-space';
import { SupportPage } from './features/support/support-page';
import { CompanyAccessPage } from './features/company-access/company-access-page';
import { SearchDialog } from './features/search/search-dialog';

const workflowLoading = () => (
  <div className="connected-empty">
    <span className="live-spinner" />
    <b>Loading workspace module</b>
  </div>
);
const LiveWorkflowPage = dynamic(() => import('./live-workflows').then((module) => module.LiveWorkflowPage), {
  loading: workflowLoading,
});
const ScenarioPlanningPage = dynamic(
  () => import('./scenario-planning').then((module) => module.ScenarioPlanningPage),
  { loading: workflowLoading },
);
const WorkforcePlanningPage = dynamic(
  () => import('./workforce-planning').then((module) => module.WorkforcePlanningPage),
  { loading: workflowLoading },
);

import {
  type Profile,
  executivePersonas,
  icons,
  navGroups,
  personalNavigation,
  roleProfiles,
} from './workspace-catalog';
import type { RoleName } from './workspace-role';
import { tenantColor } from './brand-color';

const personalSecondaryRoutes: Record<RoleName, string[]> = {
  Employee: [
    'Security',
    'Goals',
    'Performance',
    'Learning',
    'Documents',
    'Requests',
    'Policies',
    'My Expenses',
    'My Assets',
  ],
  HR: [
    'Security',
    'My Attendance',
    'My Leave',
    'My Goals',
    'My Performance',
    'My Learning',
    'My Payroll',
    'My Documents',
    'My Requests',
    'My Expenses',
    'My Assets',
  ],
  Executive: [
    'Security',
    'My Attendance',
    'My Leave',
    'My Goals',
    'My Performance',
    'My Learning',
    'My Payroll',
    'My Documents',
    'My Requests',
    'My Expenses',
    'My Assets',
  ],
};

const hrSecondaryRoutes = [
  'Recruitment',
  'Onboarding',
  'Attendance & Leave',
  'Assets & Expenses',
  'Payroll & Compensation',
  'HR Operations',
  'Employee Relations',
  'Policies & Compliance',
  'Engagement',
  'Offboarding',
];

export default function AccessibleWorkspace({
  initialRole,
  initialPersona = 'CEO',
  apiSession,
  onHome,
}: {
  initialRole: string;
  initialPersona?: string;
  apiSession: ApiSession;
  onHome: () => void;
}) {
  const role = (['Employee', 'HR', 'Executive'].includes(initialRole) ? initialRole : 'HR') as RoleName;
  const baseProfile = useMemo(
    () => (role === 'Executive' ? executivePersonas[initialPersona] || executivePersonas.CEO : roleProfiles[role]),
    [role, initialPersona],
  );
  const [branding, setBranding] = useState({ name: apiSession.user.organizationSlug, primaryColor: '#4f46e5' });
  const [liveIdentity, setLiveIdentity] = useState<{ firstName: string; lastName: string; jobTitle: string } | null>(
    null,
  );
  const profile: Profile = useMemo(() => {
    const sessionDisplayName = apiSession.user.email.split('@')[0] || 'Signed-in user';
    const name = liveIdentity ? `${liveIdentity.firstName} ${liveIdentity.lastName}` : sessionDisplayName;
    return {
      ...baseProfile,
      name,
      initials: liveIdentity
        ? `${liveIdentity.firstName[0] ?? ''}${liveIdentity.lastName[0] ?? ''}`
        : sessionDisplayName.slice(0, 2).toUpperCase(),
      position: liveIdentity?.jobTitle || baseProfile.position,
    };
  }, [apiSession.user.email, baseProfile, liveIdentity]);
  const activeAssignment = apiSession.user.assignments.find((assignment) => assignment.role === role.toUpperCase());
  const scopeLabel =
    role === 'Employee' || activeAssignment?.scope === 'SELF'
      ? 'Personal records'
      : activeAssignment?.scope === 'DEPARTMENT'
        ? 'Your authorized department'
        : 'Entire organization';
  const defaultView = role === 'Employee' ? 'Home' : role === 'HR' ? 'HR Overview' : 'Executive Overview';
  const [active, setActive] = useState(defaultView);
  const [decisionTarget, setDecisionTarget] = useState<
    | { view: 'Scenarios'; id?: string }
    | { view: 'Workforce Plans'; id?: string; scenarioId?: string }
    | { view: 'Recruitment Demand'; id?: string }
    | null
  >(null);
  const [hrSectionTarget, setHrSectionTarget] = useState<string | undefined>();
  const [restrictedView, setRestrictedView] = useState('');
  const [workspaceLens, setWorkspaceLens] = useState<'personal' | 'role'>(role === 'Employee' ? 'personal' : 'role');
  const [menu, setMenu] = useState(false);
  const [notice, setNotice] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [isMobile, setIsMobile] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const navigation = useRef<HTMLElement>(null);
  const mainScroll = useRef<HTMLElement>(null);
  const [apiDashboard, setApiDashboard] = useState<ApiDashboard | null>(null);
  const [apiUnread, setApiUnread] = useState<number | null>(null);
  const [apiState, setApiState] = useState<'loading' | 'connected' | 'failed'>('loading');
  const apiConnected = apiState === 'connected';
  const unreadCount = apiUnread ?? 0;
  useEffect(() => {
    // Must match the stylesheet: the sidebar only becomes an off-canvas drawer at 820px and below. A wider JS
    // breakpoint marks a visible sidebar `inert`, which silently swallows every click on it.
    const media = window.matchMedia('(max-width: 820px)');
    function sync() {
      setIsMobile(media.matches);
    }
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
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
    [apiSession.accessToken],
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
  useEffect(() => {
    if (menu && isMobile) (navigation.current?.querySelector('button') as HTMLButtonElement | null)?.focus();
  }, [menu, isMobile]);
  useEffect(() => {
    if (mainScroll.current) mainScroll.current.scrollTop = 0;
  }, [active, workspaceLens]);
  useEffect(() => {
    function shortcuts(event: KeyboardEvent) {
      if (event.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes((event.target as HTMLElement)?.tagName)) {
        event.preventDefault();
        setSearchOpen(true);
      }
      if (event.key === 'Escape') {
        setSearchOpen(false);
        setMenu(false);
      }
    }
    window.addEventListener('keydown', shortcuts);
    return () => window.removeEventListener('keydown', shortcuts);
  }, []);
  const personalPrimary = role === 'Employee' ? personalNavigation.Employee : personalNavigation.Shared;
  // Only an organization-scope Executive may approve payroll runs (totals only), so only they get the entry.
  const canApprovePayroll = role === 'Executive' && activeAssignment?.scope === 'ORGANIZATION';
  const roleGroups = useMemo(() => {
    if (role === 'Employee') return [navGroups.Employee[0]];
    const groups = navGroups[role].slice(1);
    if (!canApprovePayroll) return groups;
    return groups.map((group) =>
      group.items.includes('Reports') ? { ...group, items: [...group.items, 'Payroll & Compensation'] } : group,
    );
  }, [role, canApprovePayroll]);
  const rolePrimary = useMemo(() => roleGroups.flatMap((group) => group.items), [roleGroups]);
  const personalRoutes = useMemo(
    () => navGroups[role][0].items.concat(personalPrimary, personalSecondaryRoutes[role]),
    [role, personalPrimary],
  );
  useEffect(() => {
    const secondaryRoutes = [...personalSecondaryRoutes[role], ...(role === 'HR' ? hrSecondaryRoutes : [])];
    const valid = Array.from(
      new Set(
        navGroups[role]
          .flatMap((group) => group.items)
          .concat(personalPrimary, rolePrimary, secondaryRoutes, ['Notifications', 'Help center']),
      ),
    );
    function sync() {
      const parts = window.location.hash.split('/');
      if (parts[0] !== `#workspace`) {
        onHome();
        return;
      }
      if (parts[1] === role.toLowerCase()) {
        const start = role === 'Executive' ? 3 : 2;
        const requested = decodeURIComponent(parts.slice(start).join('/'));
        const view = viewFromRoute(requested, valid);
        if (requested && !view) {
          setRestrictedView(requested);
          setActive(defaultView);
          return;
        }
        setRestrictedView('');
        const next = view || defaultView;
        setActive(next);
        if (role !== 'Employee' && !['Notifications', 'Help center'].includes(next))
          setWorkspaceLens(personalRoutes.includes(next) ? 'personal' : 'role');
      }
    }
    const initial = window.setTimeout(sync, 0);
    window.addEventListener('popstate', sync);
    return () => {
      window.clearTimeout(initial);
      window.removeEventListener('popstate', sync);
    };
  }, [role, defaultView, onHome, personalPrimary, rolePrimary, personalRoutes]);
  function notify(text: string) {
    setNotice(text);
    window.setTimeout(() => setNotice(''), 1500);
  }
  function open(view: string, recordId?: string, sourceScenarioId?: string) {
    const nextDecisionTarget =
      view === 'Scenarios'
        ? { view: 'Scenarios' as const, id: recordId }
        : view === 'Workforce Plans'
          ? { view: 'Workforce Plans' as const, id: recordId, scenarioId: sourceScenarioId }
          : view === 'Recruitment Demand'
            ? { view: 'Recruitment Demand' as const, id: recordId }
            : null;
    const hrSections: Record<string, [string, string]> = {
      Recruitment: ['Talent', 'recruitment'],
      Onboarding: ['Talent', 'onboarding'],
      Performance: ['Talent', 'performance'],
      Learning: ['Talent', 'learning'],
      Engagement: ['Talent', 'engagement'],
      Offboarding: ['Talent', 'offboarding'],
      'Payroll & Compensation': ['Operations', 'payroll'],
      Documents: ['Operations', 'documents'],
      'HR Operations': ['Operations', 'email'],
      'Employee Relations': ['Operations', 'relations'],
      Benefits: ['Operations', 'benefits'],
      'Assets & Expenses': ['Operations', 'assets'],
      Insights: ['Insights & Reports', 'insights'],
      Reports: ['Insights & Reports', 'reports'],
      'Organization Structure': ['Administration', 'organization'],
      'Policies & Compliance': ['Administration', 'policies'],
      'Company Access': ['Administration', 'access'],
      'Audit Logs': ['Administration', 'audit'],
      Settings: ['Administration', 'settings'],
    };
    const section = role === 'HR' ? hrSections[view] : undefined;
    setHrSectionTarget(section?.[1]);
    const canonicalView =
      role === 'HR' && ['Scenarios', 'Workforce Plans', 'Recruitment Demand'].includes(view)
        ? 'Planning'
        : (section?.[0] ?? view);
    setDecisionTarget(nextDecisionTarget);
    setRestrictedView('');
    if (role !== 'Employee' && !['Notifications', 'Help center'].includes(canonicalView))
      setWorkspaceLens(personalRoutes.includes(canonicalView) ? 'personal' : 'role');
    setActive(canonicalView);
    setMenu(false);
    const personaPath = role === 'Executive' ? `/${encodeURIComponent(initialPersona)}` : '';
    window.history.pushState(
      { view: canonicalView },
      '',
      `#workspace/${role.toLowerCase()}${personaPath}/${routeForView(canonicalView)}`,
    );
  }
  async function refreshWorkspace() {
    setApiState('loading');
    try {
      const dashboard = await apiGet<ApiDashboard>(
        `/dashboard?workspace=${role.toUpperCase()}`,
        apiSession.accessToken,
      );
      setApiDashboard(dashboard);
      setApiState('connected');
      void loadSecondary(() => true);
      notify('Live workspace data refreshed');
    } catch {
      // Keep what is already on screen; only a workspace that never loaded falls back to the full-page message.
      if (apiDashboard) {
        setApiState('connected');
        notify('Live workspace data could not be refreshed. Your last loaded data is still shown.');
      } else setApiState('failed');
    }
  }
  async function leaveWorkspace() {
    try {
      await apiRequest('/auth/logout', { method: 'POST' }, apiSession.accessToken);
    } catch {
    } finally {
      clearStoredSession();
      onHome();
    }
  }
  const isOverview = active === defaultView;
  const liveViews = [
    'My Work',
    'My Profile',
    'My Analytics',
    'Analytics',
    'Security',
    'My Attendance',
    'Attendance',
    'My Leave',
    'Leave',
    'My Goals',
    'Goals',
    'My Performance',
    'Performance',
    'My Learning',
    'Learning',
    'My Pay & Benefits',
    'My Payroll',
    'Payroll',
    'My Expenses',
    'My Assets',
    'My Documents',
    'Documents',
    'People',
    'Organization Structure',
    'Departments',
    'Settings',
    'Recruitment',
    'Onboarding',
    'Attendance & Leave',
    'Assets & Expenses',
    'Payroll & Compensation',
    'Pay & Benefits',
    'Talent',
    'Offboarding',
    'Requests',
    'My Requests',
    'HR Operations',
    'Employee Relations',
    'Policies',
    'Policies & Compliance',
    'Engagement',
    'Experience',
    'My Team',
    'Workforce',
    'Workforce Intelligence',
    'Insights',
    'Workload',
    'Workforce Planning',
    'Reports',
    'Audit Logs',
    'Compensation',
    'Hiring',
    'Scenario Planning',
    'Risk & Forecasting',
  ];
  const personalView = (view: string) => (role === 'Employee' ? view : `My ${view}`);
  function renderConsolidatedView() {
    if (active === 'Goals & Performance')
      return (
        <WorkspaceSectionTabs
          label="Goals and performance"
          tabs={[
            {
              id: 'goals',
              label: 'Goals',
              content: <LiveWorkflowPage view={personalView('Goals')} role={role} onOpen={open} />,
            },
            {
              id: 'performance',
              label: 'Performance',
              content: <LiveWorkflowPage view={personalView('Performance')} role={role} onOpen={open} />,
            },
          ]}
        />
      );
    if (active === 'Analytics & Learning')
      return (
        <WorkspaceSectionTabs
          label="Analytics and learning"
          tabs={[
            {
              id: 'analytics',
              label: 'Analytics',
              content: <LiveWorkflowPage view={personalView('Analytics')} role={role} onOpen={open} />,
            },
            {
              id: 'learning',
              label: 'Learning',
              content: <LiveWorkflowPage view={personalView('Learning')} role={role} onOpen={open} />,
            },
          ]}
        />
      );
    if (active === 'Payroll & Documents')
      return (
        <WorkspaceSectionTabs
          label="Payroll and documents"
          tabs={[
            {
              id: 'payroll',
              label: 'Payroll',
              content: <LiveWorkflowPage view={personalView('Payroll')} role={role} onOpen={open} />,
            },
            {
              id: 'documents',
              label: 'Documents',
              content: <LiveWorkflowPage view={personalView('Documents')} role={role} onOpen={open} />,
            },
          ]}
        />
      );
    if (active === 'Requests & Activity')
      return (
        <WorkspaceSectionTabs
          label="Requests and activity"
          tabs={[
            {
              id: 'requests',
              label: 'Requests',
              content: <LiveWorkflowPage view={personalView('Requests')} role={role} onOpen={open} />,
            },
            {
              id: 'activity',
              label: 'Notifications',
              content: <LiveWorkflowPage view={personalView('Notifications')} role={role} onOpen={open} />,
            },
            {
              id: 'personal-activity',
              label: 'Activity',
              content: <LiveWorkflowPage view="Personal Activity" role={role} onOpen={open} />,
            },
            {
              id: 'engagement',
              label: 'Engagement',
              content: <LiveWorkflowPage view={personalView('Engagement Participation')} role={role} onOpen={open} />,
            },
          ]}
        />
      );
    if (role === 'HR' && active === 'Talent')
      return (
        <WorkspaceSectionTabs
          key={`talent-${hrSectionTarget ?? 'default'}`}
          label="Talent"
          className="hr-talent-tabs dense-workspace-tabs"
          initialTab={hrSectionTarget}
          tabs={['Recruitment', 'Onboarding', 'Performance', 'Learning', 'Engagement', 'Offboarding'].map((view) => ({
            id: routeForView(view),
            label: view,
            content: <LiveWorkflowPage view={view} role={role} onOpen={open} />,
          }))}
        />
      );
    if (role === 'HR' && active === 'Operations')
      return (
        <WorkspaceSectionTabs
          key={`operations-${hrSectionTarget ?? 'default'}`}
          label="Operations"
          className="hr-operations-tabs dense-workspace-tabs"
          initialTab={hrSectionTarget}
          tabs={[
            ['payroll', 'Payroll', 'Payroll & Compensation'],
            ['documents', 'Documents', 'Documents'],
            ['email', 'Email Delivery', 'HR Operations'],
            ['relations', 'Employee Relations', 'Employee Relations'],
            ['benefits', 'Benefits', 'Benefits'],
            ['assets', 'Assets & Expenses', 'Assets & Expenses'],
          ].map(([id, label, view]) => ({
            id,
            label,
            content: <LiveWorkflowPage view={view} role={role} onOpen={open} />,
          }))}
        />
      );
    if (role === 'HR' && active === 'Insights & Reports')
      return (
        <WorkspaceSectionTabs
          key={`insights-reports-${hrSectionTarget ?? 'default'}`}
          label="Insights and reports"
          initialTab={hrSectionTarget}
          tabs={[
            {
              id: 'insights',
              label: 'Insights',
              content: <LiveWorkflowPage view="Insights" role={role} onOpen={open} />,
            },
            { id: 'reports', label: 'Reports', content: <LiveWorkflowPage view="Reports" role={role} onOpen={open} /> },
          ]}
        />
      );
    if (role === 'HR' && active === 'Planning')
      return (
        <WorkspaceSectionTabs
          key={`planning-${decisionTarget?.view ?? 'default'}-${decisionTarget?.id ?? ''}-${
            decisionTarget?.view === 'Workforce Plans' ? (decisionTarget.scenarioId ?? '') : ''
          }`}
          label="Planning"
          className="hr-planning-tabs"
          initialTab={
            decisionTarget?.view === 'Scenarios'
              ? 'scenarios'
              : decisionTarget?.view === 'Workforce Plans'
                ? 'plans'
                : decisionTarget?.view === 'Recruitment Demand'
                  ? 'demand'
                  : undefined
          }
          tabs={[
            {
              id: 'scenarios',
              label: 'Scenario Planning',
              content: (
                <ScenarioPlanningPage
                  initialScenarioId={decisionTarget?.view === 'Scenarios' ? decisionTarget.id : undefined}
                  onCreatePlan={(scenarioId) => open('Workforce Plans', undefined, scenarioId)}
                />
              ),
            },
            {
              id: 'plans',
              label: 'Workforce Plans',
              content: (
                <WorkforcePlanningPage
                  canManagePlans
                  canCreateRecruitmentDemand
                  initialPlanId={decisionTarget?.view === 'Workforce Plans' ? decisionTarget.id : undefined}
                  initialScenarioId={decisionTarget?.view === 'Workforce Plans' ? decisionTarget.scenarioId : undefined}
                  onOpenDemand={(demandId) => open('Recruitment Demand', demandId)}
                />
              ),
            },
            {
              id: 'demand',
              label: 'Recruitment Demand',
              content: <RecruitmentDemandPage canCreateJobOpening />,
            },
          ]}
        />
      );
    if (role === 'HR' && active === 'Administration')
      return (
        <WorkspaceSectionTabs
          key={`administration-${hrSectionTarget ?? 'default'}`}
          label="Administration"
          className="hr-administration-tabs dense-workspace-tabs"
          initialTab={hrSectionTarget}
          tabs={[
            {
              id: 'organization',
              label: 'Organization Structure',
              content: <LiveWorkflowPage view="Organization Structure" role={role} onOpen={open} />,
            },
            {
              id: 'policies',
              label: 'Policies & Compliance',
              content: <LiveWorkflowPage view="Policies & Compliance" role={role} onOpen={open} />,
            },
            { id: 'access', label: 'Company Access', content: <CompanyAccessPage session={apiSession} /> },
            {
              id: 'audit',
              label: 'Audit Logs',
              content: <AuditLogsPage />,
            },
            {
              id: 'settings',
              label: 'Settings',
              content: <LiveWorkflowPage view="Settings" role={role} onOpen={open} />,
            },
          ]}
        />
      );
    if (active === 'Recruitment Demand') return <RecruitmentDemandPage />;
    return null;
  }
  const consolidatedView = renderConsolidatedView();
  const primaryGroups = workspaceLens === 'personal' ? [{ label: 'My Workspace', items: personalPrimary }] : roleGroups;
  if (apiState === 'failed')
    return (
      <main className="workspace-connection-error">
        <section>
          <span>
            <ShieldAlert size={30} />
          </span>
          <p className="panel-kicker">Secure connection required</p>
          <h1>Your workspace could not be loaded</h1>
          <p>
            CitiSphere did not substitute local or sample records for your company data. Check the API connection and
            try again, or sign out safely.
          </p>
          <div>
            <button className="button" onClick={() => void refreshWorkspace()}>
              <RefreshCw size={17} /> Try again
            </button>
            <button className="ghost-button" onClick={() => void leaveWorkspace()}>
              Sign out
            </button>
          </div>
        </section>
      </main>
    );
  return (
    <main
      className="workspace-shell accessible-workspace role-workspace"
      style={{ '--tenant-color': tenantColor(branding.primaryColor) } as React.CSSProperties}
    >
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
      {isMobile && menu && (
        <button
          className="mobile-nav-backdrop"
          aria-label="Close navigation"
          onClick={() => {
            setMenu(false);
            menuButton.current?.focus();
          }}
        />
      )}
      <WorkspaceSidebar
        role={role}
        profile={profile}
        branding={branding}
        workspaceLens={workspaceLens}
        groups={primaryGroups}
        active={active}
        unreadCount={unreadCount}
        menuOpen={menu}
        isMobile={isMobile}
        navigationRef={navigation}
        icons={icons}
        onClose={() => {
          setMenu(false);
          menuButton.current?.focus();
        }}
        onOpen={open}
        onPersonalWorkspace={() => {
          setWorkspaceLens('personal');
          open('Home');
        }}
        onRoleWorkspace={() => {
          setWorkspaceLens('role');
          open(role === 'HR' ? 'HR Overview' : 'Executive Overview');
        }}
        onLeave={() => void leaveWorkspace()}
      />
      <section ref={mainScroll} className="workspace-main" inert={(isMobile && menu) || searchOpen ? true : undefined}>
        <header className={`workspace-header polished-header ${isOverview ? 'overview-header' : 'compact-header'}`}>
          <div className="header-primary">
            <button ref={menuButton} className="mobile-menu" aria-label="Open navigation" onClick={() => setMenu(true)}>
              <Menu size={22} />
            </button>
            <div className="workspace-heading">
              <p className="workspace-breadcrumb">
                {branding.name} <span>/</span> {role} <span>/</span> {active}
              </p>
              <h1>{isOverview ? profile.title : active}</h1>
              <p>
                {isOverview
                  ? profile.subtitle
                  : workspaceLens === 'personal'
                    ? 'Everything about your own workday, growth and employment.'
                    : scopeLabel}
              </p>
              <div className="workspace-context">
                <i className={apiConnected ? 'connected' : ''} />
                <b>{branding.name}</b>
                <span>{workspaceLens === 'personal' ? 'Personal records' : scopeLabel}</span>
                {unavailable.length > 0 ? (
                  <button type="button" className="cl-retry-chip" onClick={() => void loadSecondary(() => true)}>
                    {unavailable.join(', ')} unavailable. Retry
                  </button>
                ) : null}
              </div>
            </div>
            <div className="header-quick-actions">
              <button aria-label="Search workspace" title="Search (/)" onClick={() => setSearchOpen(true)}>
                <Search size={20} />
              </button>
              <button aria-label="Refresh workspace" title="Refresh" onClick={refreshWorkspace}>
                <RefreshCw size={18} />
              </button>
              <button
                className="notification-button"
                aria-label={unreadCount > 0 ? `Open notifications, ${unreadCount} unread` : 'Open notifications'}
                onClick={() => open('Requests & Activity')}
              >
                <Bell size={20} />
                {unreadCount > 0 && <i>{unreadCount}</i>}
              </button>
            </div>
          </div>
        </header>
        <div className="accessible-content role-content">
          {restrictedView ? (
            <section className="page-surface access-restricted">
              <span>
                <ShieldAlert size={28} />
              </span>
              <p className="panel-kicker">Role-based access</p>
              <h2>Access restricted</h2>
              <p>
                <b>{restrictedView}</b> is not available in this {role} workspace for {scopeLabel.toLowerCase()}.
              </p>
              <button className="button" onClick={() => open(defaultView)}>
                Return to my dashboard
              </button>
            </section>
          ) : isOverview && role === 'Employee' ? (
            !apiDashboard ? (
              workflowLoading()
            ) : (
              <PersonalSpace
                role={role}
                profile={profile}
                apiDashboard={apiDashboard}
                open={open}
                refresh={refreshWorkspace}
              />
            )
          ) : isOverview ? (
            apiDashboard && (role === 'HR' || role === 'Executive') ? (
              <RoleOverview
                role={role}
                dashboard={apiDashboard}
                scopeLabel={scopeLabel}
                onOpen={open}
                onOpenRecord={(view, id) => open(view, id)}
              />
            ) : (
              workflowLoading()
            )
          ) : active === 'Home' ? (
            apiDashboard ? (
              <PersonalSpace
                role={role}
                profile={profile}
                apiDashboard={apiDashboard}
                open={open}
                refresh={refreshWorkspace}
              />
            ) : (
              workflowLoading()
            )
          ) : consolidatedView ? (
            consolidatedView
          ) : active === 'Scenarios' || active === 'Scenario Planning' ? (
            <ScenarioPlanningPage
              initialScenarioId={decisionTarget?.view === 'Scenarios' ? decisionTarget.id : undefined}
              onCreatePlan={(scenarioId) => open('Workforce Plans', undefined, scenarioId)}
            />
          ) : active === 'Workforce Plans' || active === 'Workforce Planning' ? (
            <WorkforcePlanningPage
              canDecide
              canCreateRecruitmentDemand={apiSession.user.assignments.some(
                (assignment) => assignment.role === 'HR' && assignment.scope === 'ORGANIZATION',
              )}
              initialPlanId={decisionTarget?.view === 'Workforce Plans' ? decisionTarget.id : undefined}
              initialScenarioId={decisionTarget?.view === 'Workforce Plans' ? decisionTarget.scenarioId : undefined}
              onOpenDemand={(demandId) => open('Recruitment Demand', demandId)}
            />
          ) : active === 'Notifications' ? (
            <LiveWorkflowPage view={active} role={role} onOpen={open} />
          ) : active === 'Help center' ? (
            <SupportPage role={role} persona={initialPersona} />
          ) : liveViews.includes(active) ? (
            <LiveWorkflowPage
              view={
                workspaceLens === 'personal' && role !== 'Employee' && ['Attendance', 'Leave'].includes(active)
                  ? `My ${active}`
                  : active === 'Workforce Intelligence'
                    ? 'Workforce'
                    : active
              }
              role={role}
              onOpen={open}
            />
          ) : role === 'HR' && active === 'Company Access' ? (
            <CompanyAccessPage session={apiSession} />
          ) : (
            <section className="page-surface access-restricted">
              <ShieldAlert size={28} />
              <h2>Workspace unavailable</h2>
              <p>This destination is not connected to an authenticated workflow.</p>
              <button className="button" onClick={() => open(defaultView)}>
                Return to my dashboard
              </button>
            </section>
          )}
        </div>
      </section>
      {searchOpen && (
        <SearchDialog
          role={role}
          lens={workspaceLens}
          query={query}
          setQuery={setQuery}
          onClose={() => {
            setSearchOpen(false);
            setQuery('');
          }}
          onChoose={(item) => {
            setSearchOpen(false);
            setQuery('');
            open(item.target);
          }}
        />
      )}
    </main>
  );
}

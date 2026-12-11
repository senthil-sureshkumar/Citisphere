'use client';

import { LiveWorkflowPage, ScenarioPlanningPage, WorkforcePlanningPage } from './lazy-pages';
import { ApiSession } from '../../api';
import { routeForView } from './feature-registry';
import { RecruitmentDemandPage, WorkspaceSectionTabs } from './workspace-sections';
import { AuditLogsPage } from '../hr/audit-logs';
import { CompanyAccessPage } from '../company-access/company-access-page';
import { type RoleName } from './workspace-role';

export type ConsolidatedContext = {
  active: string;
  role: RoleName;
  personalView: (view: string) => string;
  open: (view: string, recordId?: string, sourceScenarioId?: string) => void;
  hrSectionTarget?: string;
  decisionTarget:
    | { view: 'Scenarios'; id?: string }
    | { view: 'Workforce Plans'; id?: string; scenarioId?: string }
    | { view: 'Recruitment Demand'; id?: string }
    | null;
  apiSession: ApiSession;
};

export function renderConsolidatedView(ctx: ConsolidatedContext) {
  const { active, role, personalView, open, hrSectionTarget, decisionTarget, apiSession } = ctx;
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

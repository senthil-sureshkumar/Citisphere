'use client';

import { PeopleRecordsPage } from './features/people/people-page';
import { CompanySettingsPage } from './company-settings';
import { MyProfilePage } from './employee-profile';
import { OrganizationStructurePage } from './organization-structure';
import { TimeAdministrationPage } from './time-administration';
import { LifecyclePage } from './features/lifecycle/lifecycle-page';
import { RecruitmentPage } from './features/recruitment/recruitment-page';
import { EmployeeAnalyticsPage } from './employee-analytics';
import { EmployeeAnalyticsCorePage } from './employee-analytics-core';
import { ActivityCenterPage } from './activity-center';
import { EmployeeEngagementPage } from './employee-engagement';
import { EmployeeNotificationsPage } from './employee-notifications';
import { EmployeeRequestsCorePage } from './employee-requests-core';
import { AttendancePage, LeavePage } from './employee-time';
import { EmployeeTalentPage } from './employee-talent';
import { EmployeeGrowthPage } from './employee-growth';
import { LearningPage } from './features/learning/learning-page';
import { PerformancePage } from './features/performance/performance-page';
import { DocumentsPage } from './documents-workflow';
import { EmployeeDocumentsPage } from './employee-documents';
import { EmployeePayrollPage } from './employee-payroll';
import { HrDocumentsPage } from './hr-documents';
import { PayrollPage } from './features/payroll/payroll-page';
import { RequestsPage } from './employee-requests';
import { PoliciesPage } from './policies-workflow';
import { EngagementPage } from './features/engagement/engagement-page';
import { EngagementParticipationPage } from './engagement-participation';
import { PersonalActivityPage } from './personal-activity';
import { BenefitsPage } from './benefits-workflow';
import { WorkforceIntelligencePage } from './workforce-intelligence';
import { ExecutiveDepartmentsPage } from './executive-departments';
import { EmailOperationsPage } from './email-operations';
import { AssetsExpensesPage } from './assets-expenses';

import type { RoleName } from './workspace-role';
import { MyWorkPage } from './features/home/my-work-page';
import { AccountSecurityPage } from './features/account/account-security-page';
export function LiveWorkflowPage({
  view,
  role,
  onOpen,
}: {
  view: string;
  role: RoleName;
  onOpen?: (route: string) => void;
}) {
  const personal = view.startsWith('My ');
  const normalized = personal ? view.slice(3) : view;
  if (view === 'My Work') return <MyWorkPage role={role} onOpen={onOpen} />;
  if (view === 'Personal Activity') return <PersonalActivityPage onOpen={onOpen} />;
  if (normalized === 'Notifications' && (role === 'Employee' || personal))
    return <EmployeeNotificationsPage onOpen={onOpen} />;
  if (normalized === 'Notifications') return <ActivityCenterPage role={role} onOpen={onOpen} />;
  if (normalized === 'Profile')
    return <MyProfilePage onOpen={onOpen} documentsRoute={role === 'Employee' ? 'Documents' : 'My Documents'} />;
  if (normalized === 'Analytics' && (role === 'Employee' || personal))
    return <EmployeeAnalyticsCorePage onOpen={onOpen} />;
  if (normalized === 'Analytics') return <EmployeeAnalyticsPage onOpen={onOpen} useMyRoutes={role !== 'Employee'} />;
  if (normalized === 'Security') return <AccountSecurityPage />;
  if (normalized === 'Attendance') return <AttendancePage />;
  if (normalized === 'Attendance & Leave' && role !== 'Employee') return <TimeAdministrationPage role={role} />;
  if (normalized === 'Leave' || normalized === 'Attendance & Leave')
    return <LeavePage role={role} personal={personal} />;
  if (normalized === 'Documents' && (role === 'Employee' || personal)) return <EmployeeDocumentsPage />;
  if (normalized === 'Documents') return role === 'HR' && !personal ? <HrDocumentsPage /> : <DocumentsPage />;
  if (normalized === 'Payroll & Compensation') return <PayrollPage role={role} />;
  if ((normalized === 'Pay & Benefits' || normalized === 'Payroll') && (role === 'Employee' || personal))
    return <EmployeePayrollPage />;
  if (normalized === 'Pay & Benefits' || normalized === 'Payroll')
    return (
      <>
        <PayrollPage role="Employee" />
        <BenefitsPage role={role} />
      </>
    );
  if (normalized === 'Benefits') return <BenefitsPage role={role} />;
  if (normalized === 'People') return <PeopleRecordsPage role={role} />;
  if (normalized === 'Organization Structure') return <OrganizationStructurePage role={role} />;
  if (normalized === 'Departments' && role === 'Executive')
    return <ExecutiveDepartmentsPage onOpen={(route) => onOpen?.(route)} />;
  if (normalized === 'Departments')
    return (
      <div className="department-composite">
        <OrganizationStructurePage role={role} mode="departments" />
        <PeopleRecordsPage role={role} />
      </div>
    );
  if (normalized === 'Settings') return <CompanySettingsPage role={role} />;
  if (normalized === 'Recruitment') return <RecruitmentPage />;
  if (normalized === 'Onboarding') return <LifecyclePage type="ONBOARDING" />;
  if (normalized === 'Offboarding') return <LifecyclePage type="OFFBOARDING" />;
  if (role === 'HR' && !personal && (normalized === 'Performance' || normalized === 'Learning'))
    return normalized === 'Performance' ? <PerformancePage /> : <LearningPage />;
  if ((role === 'Employee' || personal) && ['Goals', 'Performance', 'Learning'].includes(normalized))
    return <EmployeeGrowthPage view={normalized} />;
  if (['Goals', 'Performance', 'Learning', 'Talent'].includes(normalized))
    return <EmployeeTalentPage view={normalized} />;
  if (normalized === 'HR Operations') return <EmailOperationsPage />;
  if (normalized === 'My Assets' || normalized === 'Assets')
    return <AssetsExpensesPage role={role} mode="Assets" personal={personal || normalized === 'My Assets'} />;
  if (normalized === 'My Expenses' || normalized === 'Expenses')
    return <AssetsExpensesPage role={role} mode="Expenses" personal={personal || normalized === 'My Expenses'} />;
  if (normalized === 'Assets & Expenses') return <AssetsExpensesPage role={role} mode="Combined" />;
  if (normalized === 'Requests' && (role === 'Employee' || personal)) return <EmployeeRequestsCorePage />;
  if (['Requests', 'Employee Relations'].includes(normalized)) return <RequestsPage role={role} />;
  if (normalized === 'Engagement Participation')
    return role === 'Employee' || personal ? <EmployeeEngagementPage /> : <EngagementParticipationPage />;
  if (['Policies', 'Policies & Compliance'].includes(normalized)) return <PoliciesPage role={role} />;
  if (['Engagement', 'Experience'].includes(normalized)) return <EngagementPage role={role} />;
  if (
    [
      'Workforce',
      'Insights',
      'Workload',
      'Workforce Planning',
      'Reports',
      'Audit Logs',
      'Compensation',
      'Hiring',
      'Scenario Planning',
      'Risk & Forecasting',
      'Team',
    ].includes(normalized)
  )
    return <WorkforceIntelligencePage view={normalized} onOpen={onOpen} role={role} />;
  return null;
}

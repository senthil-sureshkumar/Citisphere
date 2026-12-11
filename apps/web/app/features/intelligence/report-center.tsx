'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Download, FileText } from 'lucide-react';
import { apiFileUrl, apiGet } from '../../api';
import { WorkflowEmpty, WorkflowLoading, WorkflowNotice } from '../shared/workflow-ui';

type ReportSummary = {
  generatedAt: string;
  scope: string;
  range: { from: string; to: string; days: number };
  metrics: {
    headcount: number;
    active: number;
    openRoles: number;
    activeCandidates: number;
    pendingLeave: number;
    activeGoals: number;
    averageGoalProgress: number;
    overdueReviews: number;
    completedReviewsInRange: number;
    attendanceRecordsInRange: number;
    leaveRequestsInRange: number;
    engagementResponsesInRange: number;
    payrollNet: number;
    payrollRecords: number;
  };
  departments: Array<{ id: string | null; name: string; count: number }>;
  teams: Array<{ id: string | null; name: string; departmentId: string | null; count: number }>;
  trends: {
    attendance: Array<{ date: string; records: number; completed: number }>;
    leave: Array<{ date: string; requests: number; approvedDays: number; pendingDays: number }>;
    engagement: Array<{
      pulseId: string;
      title: string;
      date: string;
      responseCount: number;
      averageScore: number;
    }>;
    performance: Array<{
      date: string;
      completedReviews: number;
      ratedReviews: number;
      averageRating: number | null;
    }>;
  };
};

type HistoryPoint = { date: string };
type ReportHistory = {
  headcount: { points: Array<HistoryPoint & { headcount: number; inactive: number }>; methodology: string };
  joinsExits: { points: Array<HistoryPoint & { joins: number; exits: number }>; methodology: string };
  movements: {
    points: Array<HistoryPoint & { departmentMoves: number; teamMoves: number; inbound: number; outbound: number }>;
    methodology: string;
  };
};

type WorkforcePlan = {
  id: string;
  status: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED' | 'ARCHIVED';
  workforceGap: number;
  recruitmentDemand: { id: string; requiredHeadcount: number; status: string } | null;
};

function sum<T>(rows: T[], value: (row: T) => number) {
  return rows.reduce((total, row) => total + value(row), 0);
}

function ReportDataset({
  title,
  description,
  scope,
  source,
  period,
  hasRecords,
  emptyLabel,
  exportHref,
  children,
}: {
  title: string;
  description: string;
  scope: string;
  source: string;
  period: string;
  hasRecords: boolean;
  emptyLabel: string;
  exportHref?: string;
  children: ReactNode;
}) {
  return (
    <article className="report-dataset">
      <header className="report-dataset-heading">
        <span>
          <FileText size={18} />
        </span>
        <div>
          <h4>{title}</h4>
          <p>{description}</p>
        </div>
      </header>
      <dl className="report-meta">
        <div>
          <dt>Scope</dt>
          <dd>{scope}</dd>
        </div>
        <div>
          <dt>Source</dt>
          <dd>{source}</dd>
        </div>
        <div>
          <dt>Period</dt>
          <dd>{period}</dd>
        </div>
      </dl>
      {hasRecords ? children : <WorkflowEmpty label={emptyLabel} />}
      {exportHref && (
        <a className="button secondary small report-export" href={exportHref}>
          <Download size={15} /> Export workforce CSV
        </a>
      )}
    </article>
  );
}

export function ReportCenter({
  data,
  history,
  audience = 'HR',
}: {
  data: ReportSummary;
  history: ReportHistory | null;
  audience?: 'HR' | 'EXECUTIVE';
}) {
  const [plans, setPlans] = useState<WorkforcePlan[] | null>(null);
  const [planningError, setPlanningError] = useState('');

  useEffect(() => {
    apiGet<WorkforcePlan[]>('/workforce-plans')
      .then((result) => {
        setPlans(result);
        setPlanningError('');
      })
      .catch((error) => {
        setPlans([]);
        setPlanningError(error instanceof Error ? error.message : 'Unable to load workforce planning records');
      });
  }, []);

  const rangeLabel = `${data.range.from} to ${data.range.to}`;
  const attendanceCompleted = sum(data.trends.attendance, (point) => point.completed);
  const approvedLeaveDays = sum(data.trends.leave, (point) => point.approvedDays);
  const pendingLeaveDays = sum(data.trends.leave, (point) => point.pendingDays);
  const ratedReviews = sum(data.trends.performance, (point) => point.ratedReviews);
  const latestHeadcount = history?.headcount.points.at(-1);
  const joins = history ? sum(history.joinsExits.points, (point) => point.joins) : 0;
  const exits = history ? sum(history.joinsExits.points, (point) => point.exits) : 0;
  const departmentMoves = history ? sum(history.movements.points, (point) => point.departmentMoves) : 0;
  const teamMoves = history ? sum(history.movements.points, (point) => point.teamMoves) : 0;
  const submittedPlans = plans?.filter((plan) => plan.status === 'SUBMITTED').length ?? 0;
  const approvedPlans = plans?.filter((plan) => plan.status === 'APPROVED').length ?? 0;
  const linkedDemand = plans?.filter((plan) => plan.recruitmentDemand).length ?? 0;
  const requiredHeadcount = sum(
    (plans ?? []).flatMap((plan) => (plan.recruitmentDemand ? [plan.recruitmentDemand] : [])),
    (demand) => demand.requiredHeadcount,
  );
  const positiveGap = sum(plans ?? [], (plan) => Math.max(0, plan.workforceGap));
  const workforceCsv = apiFileUrl(`/insights/report.csv?from=${data.range.from}&to=${data.range.to}`);

  return (
    <section className="report-center" aria-label="Scoped report datasets">
      <header className="report-center-heading">
        <div>
          <p className="panel-kicker">Report center</p>
          <h3>Governed reports from live records</h3>
          <p>
            Viewing {data.scope}. Generated {new Date(data.generatedAt).toLocaleString()}.
          </p>
        </div>
        <small>Every section inherits your authenticated organization and department scope.</small>
      </header>

      <div className="report-dataset-grid">
        <ReportDataset
          title="Workforce Overview"
          description="Current workforce size and organization distribution."
          scope={data.scope}
          source="Employee, Department and Team records"
          period="Current snapshot"
          hasRecords={data.metrics.headcount > 0}
          emptyLabel="No employees exist in the authorized scope"
          exportHref={workforceCsv}
        >
          <div className="report-measures">
            <span>
              <b>{data.metrics.headcount}</b> employee records
            </span>
            <span>
              <b>{data.metrics.active}</b> headcount (active or on leave)
            </span>
            <span>
              <b>{data.departments.length}</b> departments
            </span>
            <span>
              <b>{data.teams.length}</b> teams
            </span>
          </div>
        </ReportDataset>

        <ReportDataset
          title="Headcount & Movement"
          description="Effective-dated joins, exits and recorded organization movement."
          scope={data.scope}
          source="EmployeeWorkforceFact history"
          period={rangeLabel}
          hasRecords={Boolean(
            history?.headcount.points.length || history?.joinsExits.points.length || history?.movements.points.length,
          )}
          emptyLabel="No reliable workforce history exists in this range"
        >
          <div className="report-measures">
            <span>
              <b>{latestHeadcount?.headcount ?? 0}</b> latest headcount
            </span>
            <span>
              <b>{joins}</b> joins
            </span>
            <span>
              <b>{exits}</b> exits
            </span>
            <span>
              <b>{departmentMoves + teamMoves}</b> movements
            </span>
          </div>
        </ReportDataset>

        <ReportDataset
          title="Attendance"
          description="Recorded attendance entries and completed check-outs."
          scope={data.scope}
          source="AttendanceEntry records"
          period={rangeLabel}
          hasRecords={data.metrics.attendanceRecordsInRange > 0}
          emptyLabel="No attendance records exist in this range"
        >
          <div className="report-measures">
            <span>
              <b>{data.metrics.attendanceRecordsInRange}</b> entries
            </span>
            <span>
              <b>{attendanceCompleted}</b> completed
            </span>
            <span>
              <b>{data.trends.attendance.length}</b> recorded days
            </span>
          </div>
        </ReportDataset>

        <ReportDataset
          title="Leave"
          description="Leave requests grouped by start date and recorded status."
          scope={data.scope}
          source="LeaveRequest records"
          period={rangeLabel}
          hasRecords={data.metrics.leaveRequestsInRange > 0}
          emptyLabel="No leave requests start in this range"
        >
          <div className="report-measures">
            <span>
              <b>{data.metrics.leaveRequestsInRange}</b> requests
            </span>
            <span>
              <b>{approvedLeaveDays}</b> approved days
            </span>
            <span>
              <b>{pendingLeaveDays}</b> pending days
            </span>
            <span>
              <b>{data.metrics.pendingLeave}</b> currently pending
            </span>
          </div>
        </ReportDataset>

        {audience === 'EXECUTIVE' ? (
          <ReportDataset
            title="Departments"
            description="Current workforce distribution across departments in the authorized executive scope."
            scope={data.scope}
            source="Department and Employee records"
            period="Current snapshot"
            hasRecords={data.departments.length > 0}
            emptyLabel="No department records exist in the authorized scope"
          >
            <div className="report-measures">
              {data.departments.slice(0, 6).map((department) => (
                <span key={department.id ?? department.name}>
                  <b>{department.count}</b> {department.name}
                </span>
              ))}
            </div>
          </ReportDataset>
        ) : (
          <ReportDataset
            title="Recruitment"
            description="Current approved openings and active candidate pipeline."
            scope={data.scope}
            source="JobOpening and JobApplication records"
            period="Current snapshot"
            hasRecords={data.metrics.openRoles > 0 || data.metrics.activeCandidates > 0}
            emptyLabel="No open roles or active candidates exist in scope"
          >
            <div className="report-measures">
              <span>
                <b>{data.metrics.openRoles}</b> open roles
              </span>
              <span>
                <b>{data.metrics.activeCandidates}</b> active candidates
              </span>
            </div>
          </ReportDataset>
        )}

        <ReportDataset
          title="Performance"
          description="Active goals, overdue reviews and completed review outcomes."
          scope={data.scope}
          source="PerformanceGoal and PerformanceReview records"
          period={`Current goals · reviews completed ${rangeLabel}`}
          hasRecords={
            data.metrics.activeGoals > 0 || data.metrics.completedReviewsInRange > 0 || data.metrics.overdueReviews > 0
          }
          emptyLabel="No goals or review activity are available for this report"
        >
          <div className="report-measures">
            <span>
              <b>{data.metrics.activeGoals}</b> active goals
            </span>
            <span>
              <b>{data.metrics.averageGoalProgress}%</b> average progress
            </span>
            <span>
              <b>{data.metrics.completedReviewsInRange}</b> reviews completed
            </span>
            <span>
              <b>{ratedReviews}</b> rated reviews
            </span>
          </div>
        </ReportDataset>

        <ReportDataset
          title="Engagement"
          description="Pulse results shown only after the configured anonymity threshold is met."
          scope={data.scope}
          source="Threshold-protected EngagementResponse records"
          period={rangeLabel}
          hasRecords={data.trends.engagement.length > 0}
          emptyLabel="No pulse meets the anonymity threshold in this range"
        >
          <div className="report-measures">
            <span>
              <b>{data.trends.engagement.length}</b> protected pulses
            </span>
            <span>
              <b>{data.metrics.engagementResponsesInRange}</b> eligible responses
            </span>
            <span>
              <b>{data.trends.engagement.at(-1)?.averageScore ?? '—'}</b> latest average
            </span>
          </div>
        </ReportDataset>

        {audience === 'HR' && (
          <ReportDataset
            title="Payroll"
            description="Aggregate approved or paid payroll coverage without employee-level pay details."
            scope={data.scope}
            source="Approved and paid PayrollItem records"
            period="Current recorded payroll scope"
            hasRecords={data.metrics.payrollRecords > 0}
            emptyLabel="No approved or paid payroll records exist in scope"
          >
            <div className="report-measures">
              <span>
                <b>{data.metrics.payrollRecords}</b> payroll records
              </span>
              <span>
                <b>{data.metrics.payrollNet.toLocaleString()}</b> recorded net pay
              </span>
            </div>
          </ReportDataset>
        )}

        <ReportDataset
          title="Workforce Planning"
          description="Persisted plan status, positive workforce gaps and linked recruitment demand."
          scope={data.scope}
          source="WorkforcePlan and RecruitmentDemand records"
          period="Current persisted plans"
          hasRecords={plans === null || plans.length > 0}
          emptyLabel="No workforce plans exist in the authorized scope"
        >
          {plans === null ? (
            <WorkflowLoading label="Loading workforce plans" />
          ) : (
            <div className="report-measures">
              <span>
                <b>{plans.length}</b> plans
              </span>
              <span>
                <b>{submittedPlans}</b> submitted
              </span>
              <span>
                <b>{approvedPlans}</b> approved
              </span>
              <span>
                <b>{positiveGap}</b> positive gap
              </span>
              <span>
                <b>{linkedDemand}</b> linked demands
              </span>
            </div>
          )}
        </ReportDataset>
        {audience === 'EXECUTIVE' && (
          <ReportDataset
            title="Recruitment Demand"
            description="Approved workforce gaps that produced governed recruitment demand."
            scope={data.scope}
            source="WorkforcePlan and RecruitmentDemand records"
            period="Current persisted plans"
            hasRecords={plans === null || linkedDemand > 0}
            emptyLabel="No recruitment demand is linked in the authorized scope"
          >
            {plans === null ? (
              <WorkflowLoading label="Loading recruitment demand" />
            ) : (
              <div className="report-measures">
                <span>
                  <b>{linkedDemand}</b> linked demands
                </span>
                <span>
                  <b>{requiredHeadcount}</b> required headcount
                </span>
                <span>
                  <b>{approvedPlans}</b> approved plans
                </span>
              </div>
            )}
          </ReportDataset>
        )}
      </div>
      {planningError && <WorkflowNotice text={planningError} />}
    </section>
  );
}

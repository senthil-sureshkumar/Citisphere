export type IntelligenceSection = 'overview' | 'workforce' | 'time' | 'performance' | 'insights' | 'history';

export type InsightsSummary = {
  generatedAt: string;
  timezone: string;
  scope: string;
  range: { from: string; to: string; days: number };
  metrics: {
    headcount: number;
    active: number;
    openRoles: number;
    activeCandidates: number;
    pendingLeave: number;
    activeGoals: number;
    goalsNotStarted: number;
    goalsInProgress: number;
    goalsAtRisk: number;
    goalsCompleted: number;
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
  methodology: Record<'headcount' | 'attendance' | 'leave' | 'engagement' | 'performance' | 'recruitment', string>;
  audit: Array<{ id: string; action: string; resourceType: string; createdAt: string }>;
};
export type WorkforceHistorySeries<T> = {
  scope: 'DEPARTMENT' | 'ORGANIZATION';
  departmentId: string | null;
  range: { requestedFrom: string; from: string; to: string; coverageFrom: string | null; complete: boolean };
  points: T[];
  methodology: string;
};
export type WorkforceHistory = {
  headcount: WorkforceHistorySeries<{ date: string; headcount: number; inactive: number }>;
  joinsExits: WorkforceHistorySeries<{ date: string; joins: number; exits: number }>;
  movements: WorkforceHistorySeries<{
    date: string;
    departmentMoves: number;
    teamMoves: number;
    inbound: number;
    outbound: number;
  }>;
};
export type ExplainableInsight = {
  id: string;
  organizationId: string;
  departmentId: string | null;
  teamId: string | null;
  type:
    | 'HEADCOUNT_DECLINE'
    | 'INCREASING_EXITS'
    | 'HIGH_LEAVE_ACTIVITY'
    | 'DECLINING_ENGAGEMENT'
    | 'LOW_REVIEW_COMPLETION'
    | 'HIRING_GAP';
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  status: 'OPEN' | 'RESOLVED';
  explanation: string;
  evidence: {
    rule: string;
    window: { from: string; to: string };
    metrics: Record<string, number | string | boolean>;
    references: Array<{ type: string; id: string }>;
  };
  detectedAt: string;
  resolvedAt: string | null;
};
export type ExplainableInsights = {
  generatedAt: string;
  scope: 'DEPARTMENT' | 'ORGANIZATION';
  methodology: string;
  insights: ExplainableInsight[];
};

export function evidenceLabel(value: string) {
  return value
    .replaceAll(/([A-Z])/g, ' $1')
    .replaceAll('_', ' ')
    .trim()
    .toLowerCase();
}

export function evidenceSources(references: ExplainableInsight['evidence']['references']) {
  const counts = new Map<string, number>();
  references.forEach((reference) => counts.set(reference.type, (counts.get(reference.type) ?? 0) + 1));
  return Array.from(
    counts,
    ([type, count]) => `${count} ${type.replaceAll(/([A-Z])/g, ' $1').trim()} record${count === 1 ? '' : 's'}`,
  ).join(' · ');
}

export function workforcePageTitle(view: string) {
  if (view === 'Workforce') return 'Workforce health';
  if (view === 'Insights') return 'Explainable workforce insights';
  if (view === 'Reports') return 'Scoped workforce reports';
  return view;
}

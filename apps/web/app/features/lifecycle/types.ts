export type LifecycleType = 'ONBOARDING' | 'OFFBOARDING';
export type LifecyclePerson = { id: string; firstName: string; lastName: string; jobTitle: string };
export type TemplateTask = { id: string; title: string; offsetDays: number };
export type Template = {
  id: string;
  code: string;
  name: string;
  type: LifecycleType;
  active: boolean;
  tasks: TemplateTask[];
  _count?: { plans: number };
};
export type PlanTask = { id: string; title: string; status: string; dueAt?: string | null };
export type Plan = {
  id: string;
  type: LifecycleType;
  status: string;
  targetDate: string;
  template?: { id: string; name: string } | null;
  employee: LifecyclePerson;
  tasks: PlanTask[];
};

export function progressOf(plan: Plan) {
  const done = plan.tasks.filter((task) => task.status === 'COMPLETE').length;
  return {
    done,
    total: plan.tasks.length,
    percent: plan.tasks.length ? Math.round((done / plan.tasks.length) * 100) : 0,
  };
}

export function shortDate(value?: string | null) {
  return value
    ? new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
    : 'No due date';
}

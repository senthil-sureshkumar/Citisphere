'use client';

import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { AppButton, ErrorState, FeedbackSurface, LoadingState, PageHeader, StatCard, Tabs } from '../../ui-foundation';
import { ConfirmDeleteDialog, CreatePlanDialog, CreateTemplateDialog } from './lifecycle-dialogs';
import { PlanDrawer } from './plan-drawer';
import { PlansTable } from './plans-table';
import { TemplatesTable } from './templates-table';
import { progressOf, type LifecycleType, type Template } from './types';
import { useLifecycle } from './use-lifecycle';
import './lifecycle.css';

type View = 'plans' | 'templates';

export function LifecyclePage({ type }: { type: LifecycleType }) {
  const label = type === 'ONBOARDING' ? 'Onboarding' : 'Offboarding';
  const data = useLifecycle(type);
  const [view, setView] = useState<View>('plans');
  const [openPlanId, setOpenPlanId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'plan' | 'template' | null>(null);
  const [deleting, setDeleting] = useState<Template | null>(null);
  const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  const openPlan = data.plans.find((plan) => plan.id === openPlanId) ?? null;
  const stats = useMemo(() => {
    const finished = data.plans.filter((plan) => progressOf(plan).percent === 100).length;
    return { total: data.plans.length, finished, inProgress: data.plans.length - finished };
  }, [data.plans]);

  async function run(action: () => Promise<void>, success: string) {
    try {
      await action();
      setNotice({ tone: 'success', text: success });
    } catch (failure) {
      setNotice({ tone: 'error', text: failure instanceof Error ? failure.message : 'Something went wrong' });
    }
  }

  if (data.loading && !data.plans.length && !data.templates.length)
    return <LoadingState title={`Loading ${label.toLowerCase()}`} />;
  if (data.error && !data.plans.length && !data.templates.length)
    return (
      <ErrorState
        title={`${label} could not be loaded`}
        description={data.error}
        action={<AppButton onClick={() => void data.reload()}>Try again</AppButton>}
      />
    );
  return (
    <section className="page-surface lifecycle-page">
      <PageHeader
        eyebrow="Employee lifecycle operations"
        title={label}
        description="Reusable playbooks, accountable checklists and employee milestones on one trusted record."
        action={
          <AppButton onClick={() => setDialog(view === 'plans' ? 'plan' : 'template')}>
            <Plus size={16} /> {view === 'plans' ? 'Create plan' : 'New template'}
          </AppButton>
        }
      />
      <FeedbackSurface message={notice?.text} tone={notice?.tone} />
      <div className="ui-stat-grid">
        <StatCard label="Plans" value={stats.total} />
        <StatCard label="In progress" value={stats.inProgress} tone="info" />
        <StatCard label="Completed" value={stats.finished} tone="success" />
      </div>
      <Tabs
        label={`${label} views`}
        value={view}
        onChange={setView}
        tabs={[
          { value: 'plans', label: 'Plans', count: data.plans.length },
          { value: 'templates', label: 'Templates', count: data.templates.length },
        ]}
      />
      {view === 'plans' ? (
        <PlansTable plans={data.plans} label={label} onOpen={(plan) => setOpenPlanId(plan.id)} />
      ) : (
        <TemplatesTable
          templates={data.templates}
          onToggle={(template) =>
            void run(
              () => data.setTemplateActive(template),
              `${template.name} ${template.active ? 'deactivated' : 'activated'}.`,
            )
          }
          onDelete={setDeleting}
        />
      )}
      <PlanDrawer plan={openPlan} onClose={() => setOpenPlanId(null)} onToggle={data.toggleTask} />
      {dialog === 'plan' && (
        <CreatePlanDialog
          people={data.people}
          templates={data.templates}
          onClose={() => setDialog(null)}
          onCreate={async (fields) => {
            await data.createPlan(fields);
            setNotice({ tone: 'success', text: `${label} plan created from the selected template.` });
          }}
        />
      )}
      {dialog === 'template' && (
        <CreateTemplateDialog
          type={type}
          onClose={() => setDialog(null)}
          onCreate={async (fields) => {
            await data.createTemplate(fields);
            setNotice({ tone: 'success', text: 'Reusable lifecycle template created.' });
          }}
        />
      )}
      {deleting && (
        <ConfirmDeleteDialog
          template={deleting}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            await data.removeTemplate(deleting);
            setNotice({ tone: 'success', text: 'Unused template deleted.' });
          }}
        />
      )}
    </section>
  );
}

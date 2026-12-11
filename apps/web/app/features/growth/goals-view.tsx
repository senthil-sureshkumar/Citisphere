'use client';

import { formatDate } from '../shared/format';
import { Award, CalendarDays, Plus, Target } from 'lucide-react';
import {
  AppButton,
  Drawer,
  EmptyState,
  FeedbackSurface,
  FormField,
  Input,
  Modal,
  PageHeader,
  ProgressDisplay,
  SectionHeader,
  StatCard,
  StatusBadge,
  Textarea,
} from '../../ui-foundation';
import { dueStatus } from './model';
import type { UseGrowthState } from './use-growth';
import { PearlDateInput } from '../shared/pearl-controls';

export function GoalsView({ g }: { g: UseGrowthState }) {
  const {
    selectedGoal,
    setSelectedGoal,
    progress,
    setProgress,
    message,
    tone,
    pendingId,
    createOpen,
    setCreateOpen,
    creatingGoal,
    createError,
    setCreateError,
    activeGoals,
    completeGoals,
    goalAverage,
    updateGoal,
    createGoal,
  } = g;
  return (
    <section className="page-surface employee-growth-page">
      <PageHeader
        eyebrow="Personal objectives"
        title="Goals"
        description="Create personal objectives, track assigned goals and deliberately update completed progress."
        action={
          <AppButton
            onClick={() => {
              setCreateError('');
              setCreateOpen(true);
            }}
          >
            <Plus size={16} aria-hidden="true" /> New goal
          </AppButton>
        }
      />
      <FeedbackSurface message={message} tone={tone} />
      <div className="ui-stat-grid employee-growth-stats">
        <StatCard
          label="Active goals"
          value={activeGoals.length}
          note="Still in progress"
          icon={<Target />}
          tone="info"
        />
        <StatCard
          label="Completed"
          value={completeGoals.length}
          note="Finished objectives"
          icon={<Award />}
          tone="success"
        />
        <StatCard label="Overall progress" value={`${goalAverage}%`} note="Average across your goals" />
      </div>
      <SectionHeader title="Active goals" description="Personal and assigned objectives still in progress." />
      <div className="employee-goal-list">
        {activeGoals.map((goal) => {
          const due = dueStatus(goal.targetDate, goal.status === 'COMPLETED');
          return (
            <button
              key={goal.id}
              type="button"
              onClick={() => {
                setSelectedGoal(goal);
                setProgress(goal.progress);
              }}
            >
              <span>
                <Target size={18} />
              </span>
              <div>
                <b>{goal.title}</b>
                <p>{goal.description}</p>
                <ProgressDisplay value={goal.progress} label="Progress" />
              </div>
              <div>
                <StatusBadge status={goal.source === 'PERSONAL' ? 'Personal' : 'Assigned'} tone="neutral" />
                <StatusBadge status={goal.status} />
                <StatusBadge status={due.label} tone={due.tone} />
              </div>
            </button>
          );
        })}
        {!activeGoals.length ? (
          <EmptyState
            title="No active goals"
            description="Create a personal goal or return when an assigned objective is available."
            action={
              <AppButton
                onClick={() => {
                  setCreateError('');
                  setCreateOpen(true);
                }}
              >
                Create a goal
              </AppButton>
            }
          />
        ) : null}
      </div>
      {completeGoals.length ? (
        <>
          <SectionHeader title="Completed goals" description="Objectives that reached 100% progress." />
          <div className="employee-goal-list">
            {completeGoals.map((goal) => (
              <button
                key={goal.id}
                type="button"
                onClick={() => {
                  setSelectedGoal(goal);
                  setProgress(goal.progress);
                }}
              >
                <span>
                  <Award size={18} />
                </span>
                <div>
                  <b>{goal.title}</b>
                  <p>{goal.description}</p>
                  <ProgressDisplay value={goal.progress} label="Progress" />
                </div>
                <div>
                  <StatusBadge status={goal.source === 'PERSONAL' ? 'Personal' : 'Assigned'} tone="neutral" />
                  <StatusBadge status={goal.status} />
                </div>
              </button>
            ))}
          </div>
        </>
      ) : null}
      <Modal
        open={createOpen}
        title="Create a personal goal"
        description="This objective belongs only to your authenticated employee profile."
        onClose={() => !creatingGoal && setCreateOpen(false)}
        closeOnEscape={!creatingGoal}
        footer={
          <div className="ui-form-actions">
            <AppButton variant="secondary" type="button" disabled={creatingGoal} onClick={() => setCreateOpen(false)}>
              Cancel
            </AppButton>
            <AppButton type="submit" form="create-personal-goal" loading={creatingGoal} loadingLabel="Creating…">
              Create goal
            </AppButton>
          </div>
        }
      >
        <form id="create-personal-goal" className="ui-form-stack" onSubmit={(event) => void createGoal(event)}>
          <FeedbackSurface message={createError} tone="error" />
          <FormField label="Goal title" htmlFor="personal-goal-title" required>
            <Input id="personal-goal-title" name="title" maxLength={160} required autoFocus />
          </FormField>
          <FormField label="Description" htmlFor="personal-goal-description" required>
            <Textarea id="personal-goal-description" name="description" maxLength={1500} rows={4} required />
          </FormField>
          <FormField
            label="Success criteria / target"
            htmlFor="personal-goal-success"
            helper="Describe the measurable outcome that will mean this goal is complete."
            required
          >
            <Textarea id="personal-goal-success" name="successCriteria" maxLength={1500} rows={3} required />
          </FormField>
          <FormField label="Due date" required>
            <PearlDateInput
              name="targetDate"
              ariaLabel="Due date"
              min={new Date().toISOString().slice(0, 10)}
              required
            />
          </FormField>
        </form>
      </Modal>
      <Drawer
        open={Boolean(selectedGoal)}
        title={selectedGoal?.title ?? 'Goal details'}
        description="Review the objective and update only your permitted progress value."
        onClose={() => setSelectedGoal(null)}
        footer={
          selectedGoal ? (
            <AppButton loading={pendingId === selectedGoal.id} onClick={() => void updateGoal()}>
              Save progress
            </AppButton>
          ) : undefined
        }
      >
        {selectedGoal ? (
          <div className="employee-detail-stack">
            <StatusBadge status={selectedGoal.status} />
            <StatusBadge
              status={selectedGoal.source === 'PERSONAL' ? 'Personal goal' : 'Assigned goal'}
              tone="neutral"
            />
            <p>{selectedGoal.description}</p>
            {selectedGoal.successCriteria ? (
              <div className="employee-goal-criteria">
                <b>Success criteria</b>
                <p>{selectedGoal.successCriteria}</p>
              </div>
            ) : null}
            <p>
              <CalendarDays size={16} /> Due {formatDate(selectedGoal.targetDate)}
            </p>
            <FormField label="Progress" helper="Choose the completed percentage, then save deliberately.">
              <Input
                type="range"
                min={0}
                max={100}
                step={5}
                value={progress}
                onChange={(event) => setProgress(Number(event.target.value))}
              />
            </FormField>
            <ProgressDisplay value={progress} label="Selected progress" />
          </div>
        ) : null}
      </Drawer>
    </section>
  );
}

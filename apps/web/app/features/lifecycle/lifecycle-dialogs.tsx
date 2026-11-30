'use client';

import { useState } from 'react';
import { PearlDateInput } from '../../pearl-controls';
import { AppButton, FeedbackSurface, Modal } from '../../ui-foundation';
import { DialogForm, type Fields } from '../shared/dialog-form';
import type { LifecyclePerson, LifecycleType, Template } from './types';

const inTwoWeeks = () => new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

export function CreatePlanDialog({
  people,
  templates,
  onClose,
  onCreate,
}: {
  people: LifecyclePerson[];
  templates: Template[];
  onClose: () => void;
  onCreate: (fields: Fields) => Promise<void>;
}) {
  const active = templates.filter((item) => item.active);
  return (
    <DialogForm
      title="Create employee plan"
      description="Due dates are calculated automatically from the selected playbook."
      submitLabel="Create plan"
      onClose={onClose}
      onSubmit={onCreate}
    >
      <label className="full">
        Employee
        <select name="employeeId" required defaultValue="">
          <option value="" disabled>
            Select employee
          </option>
          {people.map((person) => (
            <option value={person.id} key={person.id}>
              {person.firstName} {person.lastName} · {person.jobTitle}
            </option>
          ))}
        </select>
      </label>
      <label>
        Target date
        <PearlDateInput name="targetDate" defaultValue={inTwoWeeks()} ariaLabel="Choose plan target date" required />
      </label>
      <label>
        Template
        <select name="templateId" defaultValue={active[0]?.id ?? ''}>
          <option value="">Default active template</option>
          {active.map((item) => (
            <option value={item.id} key={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
    </DialogForm>
  );
}

export function CreateTemplateDialog({
  type,
  onClose,
  onCreate,
}: {
  type: LifecycleType;
  onClose: () => void;
  onCreate: (fields: Fields) => Promise<void>;
}) {
  return (
    <DialogForm
      title="Build a lifecycle template"
      description="One task per line. Add an offset such as “-7 | Prepare equipment”."
      submitLabel="Save template"
      onClose={onClose}
      onSubmit={onCreate}
    >
      <label>
        Template code
        <input name="code" placeholder="ENGINEERING_ONBOARDING" required />
      </label>
      <label>
        Lifecycle
        <select name="type" defaultValue={type}>
          <option value="ONBOARDING">Onboarding</option>
          <option value="OFFBOARDING">Offboarding</option>
        </select>
      </label>
      <label className="full">
        Template name
        <input name="name" placeholder="Engineering onboarding" required />
      </label>
      <label className="full">
        Checklist tasks
        <textarea
          name="tasks"
          rows={7}
          defaultValue={
            '-7 | Prepare equipment\n0 | Welcome orientation\n3 | Manager check-in\n30 | First-month review'
          }
          required
        />
      </label>
    </DialogForm>
  );
}

export function ConfirmDeleteDialog({
  template,
  onClose,
  onConfirm,
}: {
  template: Template;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  return (
    <Modal
      open
      title={`Delete ${template.name}?`}
      description="Templates already used by plans should be deactivated instead."
      onClose={onClose}
    >
      <FeedbackSurface message={error} tone="error" />
      <div className="person-form">
        <footer>
          <AppButton variant="ghost" onClick={onClose}>
            Keep it
          </AppButton>
          <AppButton
            variant="danger"
            loading={pending}
            loadingLabel="Deleting…"
            onClick={async () => {
              setPending(true);
              try {
                await onConfirm();
                onClose();
              } catch (failure) {
                setError(failure instanceof Error ? failure.message : 'Unable to delete template');
              } finally {
                setPending(false);
              }
            }}
          >
            Delete template
          </AppButton>
        </footer>
      </div>
    </Modal>
  );
}

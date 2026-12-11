'use client';

import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { PearlDateInput } from '../shared/pearl-controls';
import { AppButton, FeedbackSurface, Modal } from '../../ui-foundation';
import '../shared/record-form.css';
import type { Application, Department, OnboardingTemplate, Person } from './types';

const defaultStart = () => new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

export function HireDialog({
  application,
  departments,
  people,
  templates,
  onClose,
  onHire,
}: {
  application: Application | null;
  departments: Department[];
  people: Person[];
  templates: OnboardingTemplate[];
  onClose: () => void;
  onHire: (application: Application, fields: Record<string, FormDataEntryValue>) => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  if (!application) return null;
  return (
    <Modal
      open
      title={`Hire ${application.candidate.firstName}`}
      description="Creates the employee record, a secure activation email and an onboarding plan together."
      onClose={onClose}
    >
      <form
        className="person-form"
        onSubmit={async (event) => {
          event.preventDefault();
          setPending(true);
          setError('');
          try {
            await onHire(application, Object.fromEntries(new FormData(event.currentTarget)));
          } catch (failure) {
            setError(failure instanceof Error ? failure.message : 'Unable to convert candidate');
          } finally {
            setPending(false);
          }
        }}
      >
        <FeedbackSurface message={error} tone="error" />
        <div className="person-form-grid">
          <label>
            Employee number
            <input name="employeeNumber" placeholder="EMP-1042" required />
          </label>
          <label>
            Start date
            <PearlDateInput
              name="startDate"
              defaultValue={defaultStart()}
              ariaLabel="Choose employee start date"
              required
            />
          </label>
          <label className="full">
            Job title
            <input name="jobTitle" defaultValue={application.jobOpening.title} required />
          </label>
          <label>
            Department
            <select name="departmentId" defaultValue={application.jobOpening.department?.id ?? ''}>
              <option value="">No department</option>
              {departments.map((item) => (
                <option value={item.id} key={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Manager
            <select name="managerId" defaultValue="">
              <option value="">Assign later</option>
              {people.map((person) => (
                <option value={person.id} key={person.id}>
                  {person.firstName} {person.lastName}
                </option>
              ))}
            </select>
          </label>
          <label className="full">
            Onboarding template
            <select name="templateId" defaultValue={templates[0]?.id ?? ''}>
              <option value="">Standard checklist</option>
              {templates.map((item) => (
                <option value={item.id} key={item.id}>
                  {item.name} · {item.tasks.length} tasks
                </option>
              ))}
            </select>
          </label>
        </div>
        <footer>
          <AppButton type="button" variant="ghost" onClick={onClose}>
            Cancel
          </AppButton>
          <AppButton type="submit" loading={pending} loadingLabel="Creating…">
            <Sparkles size={16} /> Create connected hire
          </AppButton>
        </footer>
      </form>
    </Modal>
  );
}

'use client';

import { PearlDateInput } from '../../pearl-controls';
import { DialogForm, type Fields } from '../shared/dialog-form';
import type { Person } from './types';

function EmployeeSelect({ people }: { people: Person[] }) {
  return (
    <label className="full">
      Employee
      <select name="employeeId" required defaultValue="">
        <option value="" disabled>
          Select employee
        </option>
        {people
          .filter((person) => person.status === 'ACTIVE')
          .map((person) => (
            <option key={person.id} value={person.id}>
              {person.firstName} {person.lastName} · {person.jobTitle}
            </option>
          ))}
      </select>
    </label>
  );
}

export function InitiateReviewDialog({
  people,
  onClose,
  onSubmit,
}: {
  people: Person[];
  onClose: () => void;
  onSubmit: (data: Fields) => Promise<void>;
}) {
  return (
    <DialogForm
      title="Initiate performance review"
      description="Starts the review cycle for one employee."
      submitLabel="Initiate review"
      onClose={onClose}
      onSubmit={onSubmit}
    >
      <EmployeeSelect people={people} />
      <label>
        Cycle name
        <input name="cycleName" placeholder="2026 annual review" required />
      </label>
      <label>
        Due date
        <PearlDateInput name="dueDate" ariaLabel="Choose review due date" required />
      </label>
    </DialogForm>
  );
}

export function CreateGoalDialog({
  people,
  onClose,
  onSubmit,
}: {
  people: Person[];
  onClose: () => void;
  onSubmit: (data: Fields) => Promise<void>;
}) {
  return (
    <DialogForm
      title="Create employee goal"
      description="A goal has a clear target date and success criteria."
      submitLabel="Create goal"
      onClose={onClose}
      onSubmit={onSubmit}
    >
      <EmployeeSelect people={people} />
      <label>
        Goal title
        <input name="title" maxLength={160} required />
      </label>
      <label>
        Target date
        <PearlDateInput name="targetDate" ariaLabel="Choose goal target date" required />
      </label>
      <label className="full">
        Description
        <textarea name="description" maxLength={1500} required />
      </label>
      <label className="full">
        Success criteria / target
        <textarea name="successCriteria" maxLength={1500} required />
      </label>
    </DialogForm>
  );
}

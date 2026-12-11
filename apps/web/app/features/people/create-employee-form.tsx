'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import { PearlDateInput } from '../shared/pearl-controls';
import type { Department, Person, Team } from '../shared/admin-types';
import { AppButton, FeedbackSurface, Modal } from '../../ui-foundation';

export function CreateEmployeeForm({
  open,
  departments,
  teams,
  people,
  onClose,
  onCreate,
}: {
  open: boolean;
  departments: Department[];
  teams: Team[];
  people: Person[];
  onClose: () => void;
  onCreate: (raw: Record<string, FormDataEntryValue>) => Promise<void>;
}) {
  const [departmentId, setDepartmentId] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  return (
    <Modal
      open={open}
      title="Invite a new employee"
      description="The account starts in preboarding and receives a secure activation invitation."
      onClose={onClose}
    >
      <form
        className="person-form"
        onSubmit={async (event) => {
          event.preventDefault();
          const form = event.currentTarget;
          setPending(true);
          setError('');
          try {
            await onCreate(Object.fromEntries(new FormData(form)));
            form.reset();
            setDepartmentId('');
            onClose();
          } catch (failure) {
            setError(failure instanceof Error ? failure.message : 'Unable to create employee');
          } finally {
            setPending(false);
          }
        }}
      >
        <FeedbackSurface message={error} tone="error" />
        <div className="person-form-grid">
          <label>
            Employee number
            <input name="employeeNumber" required />
          </label>
          <label>
            Job title
            <input name="jobTitle" required />
          </label>
          <label>
            First name
            <input name="firstName" required />
          </label>
          <label>
            Last name
            <input name="lastName" required />
          </label>
          <label className="full">
            Work email
            <input name="workEmail" type="email" required />
          </label>
          <label>
            Department
            <select
              name="departmentId"
              value={departmentId}
              onChange={(event) => setDepartmentId(event.target.value)}
              required
            >
              <option value="">Choose department</option>
              {departments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Team
            <select name="teamId">
              <option value="">No team yet</option>
              {teams
                .filter((item) => !departmentId || item.departmentId === departmentId)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Manager
            <select name="managerId">
              <option value="">No manager</option>
              {people.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.firstName} {item.lastName}
                </option>
              ))}
            </select>
          </label>
          <label>
            Joining date
            <PearlDateInput name="joinedAt" defaultValue={new Date().toISOString().slice(0, 10)} required />
          </label>
        </div>
        <footer>
          <AppButton type="button" variant="ghost" onClick={onClose}>
            Cancel
          </AppButton>
          <AppButton type="submit" loading={pending} loadingLabel="Creating…">
            <Plus size={16} /> Create and invite
          </AppButton>
        </footer>
      </form>
    </Modal>
  );
}

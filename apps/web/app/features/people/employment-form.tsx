'use client';

import { useMemo } from 'react';
import { PearlDateInput } from '../shared/pearl-controls';
import type { Department, Location, Person, Team } from '../shared/admin-types';
import { SaveForm, type RawForm } from './save-form';

const STATUSES = ['PREBOARDING', 'ACTIVE', 'LEAVE_OF_ABSENCE', 'OFFBOARDED'];

export function EmploymentForm({
  person,
  people,
  departments,
  teams,
  locations,
  canEdit,
  onSave,
}: {
  person: Person;
  people: Person[];
  departments: Department[];
  teams: Team[];
  locations: Location[];
  canEdit: boolean;
  onSave: (raw: RawForm) => Promise<void>;
}) {
  const compatibleTeams = useMemo(
    () => teams.filter((team) => team.departmentId === (person.departmentId ?? person.department?.id)),
    [teams, person],
  );
  const off = !canEdit;
  return (
    <SaveForm
      title="Employment details"
      hint={
        canEdit
          ? 'Changes need a business reason and an effective date, and are kept in the history.'
          : 'Read-only for your role.'
      }
      submitLabel="Save employment record"
      successMessage="Employment record updated with a permanent change-history entry."
      onSave={onSave}
    >
      <label>
        First name
        <input name="firstName" defaultValue={person.firstName} disabled={off} />
      </label>
      <label>
        Last name
        <input name="lastName" defaultValue={person.lastName} disabled={off} />
      </label>
      <label>
        Job title
        <input name="jobTitle" defaultValue={person.jobTitle} disabled={off} />
      </label>
      <label>
        Status
        <select name="status" defaultValue={person.status} disabled={off}>
          {STATUSES.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
      </label>
      <label>
        Department
        <select name="departmentId" defaultValue={person.departmentId ?? person.department?.id ?? ''} disabled={off}>
          <option value="">Unassigned</option>
          {departments.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Team
        <select name="teamId" defaultValue={person.teamId ?? person.team?.id ?? ''} disabled={off}>
          <option value="">Unassigned</option>
          {compatibleTeams.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </select>
      </label>
      <label>
        Location
        <select name="locationId" defaultValue={person.locationId ?? person.location?.id ?? ''} disabled={off}>
          <option value="">Unassigned</option>
          {locations
            .filter((item) => item.active)
            .map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
        </select>
      </label>
      <label>
        Manager
        <select name="managerId" defaultValue={person.managerId ?? person.manager?.id ?? ''} disabled={off}>
          <option value="">No manager</option>
          {people
            .filter((item) => item.id !== person.id)
            .map((item) => (
              <option key={item.id} value={item.id}>
                {item.firstName} {item.lastName}
              </option>
            ))}
        </select>
      </label>
      {canEdit && (
        <>
          <label>
            Effective date
            <PearlDateInput
              name="effectiveAt"
              defaultValue={new Date().toISOString().slice(0, 10)}
              ariaLabel="Choose effective date"
              required
            />
          </label>
          <label className="full">
            Reason
            <textarea name="reason" required placeholder="Why is this record changing?" />
          </label>
        </>
      )}
    </SaveForm>
  );
}

'use client';

import { useState } from 'react';

export type PickerPerson = {
  id: string;
  firstName: string;
  lastName: string;
  jobTitle?: string;
  employeeNumber?: string;
  status?: string;
};

/** A select with a search box above it, so one person can be found quickly in a long list. */
export function EmployeePicker({
  people,
  name = 'employeeId',
  label = 'Employee',
  className,
}: {
  people: PickerPerson[];
  name?: string;
  label?: string;
  className?: string;
}) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState('');
  const active = people.filter((person) => !person.status || person.status === 'ACTIVE');
  const needle = query.trim().toLowerCase();
  const shown = active.filter(
    (person) =>
      person.id === selected ||
      !needle ||
      `${person.firstName} ${person.lastName} ${person.jobTitle ?? ''} ${person.employeeNumber ?? ''}`
        .toLowerCase()
        .includes(needle),
  );
  return (
    <label className={className}>
      {label}
      {active.length > 8 && (
        <input
          type="search"
          aria-label={`Search ${label.toLowerCase()}`}
          placeholder="Type to search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      )}
      <select name={name} required value={selected} onChange={(event) => setSelected(event.target.value)}>
        <option value="" disabled>
          Select employee{needle ? ` (${shown.length} match${shown.length === 1 ? '' : 'es'})` : ''}
        </option>
        {shown.map((person) => (
          <option key={person.id} value={person.id}>
            {person.firstName} {person.lastName}
            {person.jobTitle ? ` · ${person.jobTitle}` : person.employeeNumber ? ` · ${person.employeeNumber}` : ''}
          </option>
        ))}
      </select>
    </label>
  );
}

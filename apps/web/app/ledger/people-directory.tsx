'use client';

import { useCallback, useEffect, useId, useMemo, useState } from 'react';
import { apiGet } from '../api';
import { classicViewHref } from './nav';
import { EmptyPanel, ErrorPanel, LoadingPanel } from './states';

type Person = {
  id: string;
  employeeNumber: string;
  firstName: string;
  lastName: string;
  workEmail: string;
  jobTitle: string;
  status: string;
  department: { id: string; name: string } | null;
  location: { id: string; name: string } | null;
};

const statusLabel = (status: string) => status.charAt(0) + status.slice(1).toLowerCase().replace(/_/g, ' ');
const statusTone = (status: string) => (status === 'ACTIVE' ? 'is-ok' : status === 'TERMINATED' ? 'is-bad' : '');

/** The directory of people the signed-in HR user may see. Search and filters narrow the list; they never change it. */
export function PeopleDirectory() {
  const searchId = useId();
  const departmentId = useId();
  const [people, setPeople] = useState<Person[] | null>(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('');

  const load = useCallback(() => {
    setError('');
    setPeople(null);
    apiGet<Person[]>('/people')
      .then(setPeople)
      .catch((reason: Error) => setError(reason.message));
  }, []);
  useEffect(load, [load]);

  const departments = useMemo(
    () =>
      Array.from(new Set((people ?? []).map((person) => person.department?.name).filter(Boolean) as string[])).sort(),
    [people],
  );
  const visible = useMemo(() => {
    const term = query.trim().toLowerCase();
    return (people ?? []).filter((person) => {
      if (department && person.department?.name !== department) return false;
      if (!term) return true;
      return [person.firstName, person.lastName, person.employeeNumber, person.jobTitle, person.workEmail]
        .join(' ')
        .toLowerCase()
        .includes(term);
    });
  }, [people, query, department]);

  if (error) return <ErrorPanel title="People could not be loaded" message={error} onRetry={load} />;
  if (!people) return <LoadingPanel label="Loading people" />;
  if (people.length === 0)
    return (
      <div className="cl-panel">
        <EmptyPanel title="No people yet">People you add in the classic People view appear here.</EmptyPanel>
      </div>
    );

  return (
    <section className="cl-panel cl-directory" aria-label="People directory">
      <form
        className="cl-filters"
        role="search"
        aria-label="Filter the directory"
        onSubmit={(event) => event.preventDefault()}
      >
        <div className="cl-field">
          <label htmlFor={searchId}>Filter people</label>
          <input
            id={searchId}
            type="search"
            autoComplete="off"
            placeholder="Name, number, title or email"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>
        <div className="cl-field">
          <label htmlFor={departmentId}>Department</label>
          <select id={departmentId} value={department} onChange={(event) => setDepartment(event.target.value)}>
            <option value="">All departments</option>
            {departments.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
        <a className="cl-button is-secondary" href={classicViewHref('HR', 'People')}>
          Manage in classic People
        </a>
      </form>
      <p className="cl-metric-note" role="status">
        Showing {visible.length} of {people.length} {people.length === 1 ? 'person' : 'people'}
      </p>
      {visible.length === 0 ? (
        <EmptyPanel title="No one matches">Try a different name or clear the department filter.</EmptyPanel>
      ) : (
        <div className="cl-table-wrap" role="region" aria-label="People table" tabIndex={0}>
          <table className="cl-table">
            <caption className="cl-sr-only">People in your organization</caption>
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Job title</th>
                <th scope="col">Department</th>
                <th scope="col">Location</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((person) => (
                <tr key={person.id}>
                  <th scope="row">
                    <strong>
                      {person.firstName} {person.lastName}
                    </strong>
                    <small>{person.employeeNumber}</small>
                  </th>
                  <td>{person.jobTitle}</td>
                  <td>{person.department?.name ?? 'Not assigned'}</td>
                  <td>{person.location?.name ?? 'Not recorded'}</td>
                  <td>
                    <span className={`cl-badge ${statusTone(person.status)}`}>{statusLabel(person.status)}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

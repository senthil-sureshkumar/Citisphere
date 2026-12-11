'use client';

import { AppButton, Avatar, DataTable, EmptyState, StatusBadge } from '../../ui-foundation';
import type { Person } from '../shared/admin-types';
import { PAGE_SIZE } from './use-people-directory';

export function PeopleTable({
  rows,
  total,
  page,
  pageCount,
  selectedId,
  onOpen,
  onPage,
  onClear,
}: {
  rows: Person[];
  total: number;
  page: number;
  pageCount: number;
  selectedId: string | null;
  onOpen: (person: Person) => void;
  onPage: (page: number) => void;
  onClear: () => void;
}) {
  return (
    <>
      <DataTable
        label="People directory"
        className="people-table"
        empty={
          rows.length ? undefined : (
            <EmptyState
              compact
              title="No employees match these filters"
              description="Adjust the search or filters to see more permitted records."
              action={
                <AppButton variant="secondary" onClick={onClear}>
                  Clear filters
                </AppButton>
              }
            />
          )
        }
      >
        <table>
          <thead>
            <tr>
              <th>Employee</th>
              <th>ID</th>
              <th>Department / team</th>
              <th>Location</th>
              <th>Manager</th>
              <th>Joined</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((person) => (
              <tr
                key={person.id}
                className={`is-clickable${selectedId === person.id ? ' is-selected' : ''}`}
                tabIndex={0}
                onClick={() => onOpen(person)}
                onKeyDown={(event) => (event.key === 'Enter' || event.key === ' ') && onOpen(person)}
              >
                <td>
                  <span className="people-cell">
                    <Avatar name={`${person.firstName} ${person.lastName}`} size="small" />
                    <span>
                      <strong>
                        {person.firstName} {person.lastName}
                      </strong>
                      <small>{person.jobTitle}</small>
                    </span>
                  </span>
                </td>
                <td>{person.employeeNumber}</td>
                <td>
                  {person.department?.name ?? 'Unassigned'}
                  <small>{person.team?.name ?? 'No team'}</small>
                </td>
                <td>{person.location?.name ?? '—'}</td>
                <td>{person.manager ? `${person.manager.firstName} ${person.manager.lastName}` : '—'}</td>
                <td>
                  {new Date(person.joinedAt).toLocaleDateString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                    timeZone: 'UTC',
                  })}
                </td>
                <td>
                  <StatusBadge status={person.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </DataTable>
      <div className="directory-pagination">
        <span>
          {total === 0
            ? '0 people'
            : `${(page - 1) * PAGE_SIZE + 1}–${Math.min(page * PAGE_SIZE, total)} of ${total} people`}
        </span>
        <AppButton variant="ghost" disabled={page === 1} onClick={() => onPage(page - 1)}>
          Previous
        </AppButton>
        <span>
          Page {page} of {pageCount}
        </span>
        <AppButton variant="ghost" disabled={page === pageCount} onClick={() => onPage(page + 1)}>
          Next
        </AppButton>
      </div>
    </>
  );
}

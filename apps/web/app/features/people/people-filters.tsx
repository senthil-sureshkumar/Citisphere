'use client';

import { AppButton, FilterBar, SearchField, Select, formatStatus } from '../../ui-foundation';
import type { Department, Location, Team } from '../shared/admin-types';
import { NO_FILTERS, type PeopleFilters, type PeopleSort } from './use-people-directory';

const STATUSES = ['PREBOARDING', 'ACTIVE', 'LEAVE_OF_ABSENCE', 'OFFBOARDED'];

export function PeopleFilterBar({
  filters,
  sort,
  total,
  departments,
  teams,
  locations,
  onChange,
  onSort,
}: {
  filters: PeopleFilters;
  sort: PeopleSort;
  total: number;
  departments: Department[];
  teams: Team[];
  locations: Location[];
  onChange: (next: Partial<PeopleFilters>) => void;
  onSort: (sort: PeopleSort) => void;
}) {
  const active = JSON.stringify(filters) !== JSON.stringify(NO_FILTERS);
  return (
    <div className="people-filters">
      <SearchField
        aria-label="Search people"
        value={filters.query}
        onChange={(event) => onChange({ query: event.target.value })}
        placeholder="Search name, title or ID"
      />
      <FilterBar
        result={
          <>
            <b>{total}</b> in your permitted scope
          </>
        }
      >
        <Select
          aria-label="Filter by department"
          value={filters.department}
          onChange={(event) => onChange({ department: event.target.value, team: '' })}
        >
          <option value="">All departments</option>
          {departments.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Filter by team"
          value={filters.team}
          onChange={(event) => onChange({ team: event.target.value })}
        >
          <option value="">All teams</option>
          {teams
            .filter((item) => !filters.department || item.departmentId === filters.department)
            .map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
        </Select>
        <Select
          aria-label="Filter by location"
          value={filters.location}
          onChange={(event) => onChange({ location: event.target.value })}
        >
          <option value="">All locations</option>
          {locations.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Filter by status"
          value={filters.status}
          onChange={(event) => onChange({ status: event.target.value })}
        >
          <option value="">All statuses</option>
          {STATUSES.map((value) => (
            <option key={value} value={value}>
              {formatStatus(value)}
            </option>
          ))}
        </Select>
        <Select aria-label="Sort employees" value={sort} onChange={(event) => onSort(event.target.value as PeopleSort)}>
          <option value="name">Name A–Z</option>
          <option value="recent">Newest joiners</option>
        </Select>
        {active && (
          <AppButton variant="ghost" onClick={() => onChange(NO_FILTERS)}>
            Clear
          </AppButton>
        )}
      </FilterBar>
    </div>
  );
}

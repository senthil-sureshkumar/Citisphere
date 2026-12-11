'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiGet, apiRequest } from '../../api';
import type { Department, Location, Person, Team } from '../shared/admin-types';

export const PAGE_SIZE = 15;
export type PeopleFilters = { query: string; department: string; team: string; location: string; status: string };
export const NO_FILTERS: PeopleFilters = { query: '', department: '', team: '', location: '', status: '' };
export type PeopleSort = 'name' | 'recent';

const fullName = (person: Pick<Person, 'firstName' | 'lastName'>) => `${person.firstName} ${person.lastName}`;

export function usePeopleDirectory() {
  const [people, setPeople] = useState<Person[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filters, setFilters] = useState<PeopleFilters>(NO_FILTERS);
  const [sort, setSort] = useState<PeopleSort>('name');
  const [page, setPage] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, d, l, t] = await Promise.all([
        apiGet<Person[]>('/people'),
        apiGet<Department[]>('/organization/departments'),
        apiGet<Location[]>('/organization/locations'),
        apiGet<Team[]>('/organization/teams'),
      ]);
      setPeople(p);
      setDepartments(d);
      setLocations(l);
      setTeams(t);
      setError('');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Unable to load people records');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const term = filters.query.trim().toLowerCase();
    return people
      .filter(
        (person) =>
          (!term ||
            `${fullName(person)} ${person.employeeNumber} ${person.jobTitle} ${person.department?.name ?? ''} ${person.team?.name ?? ''}`
              .toLowerCase()
              .includes(term)) &&
          (!filters.department || person.department?.id === filters.department) &&
          (!filters.team || person.team?.id === filters.team) &&
          (!filters.location || person.location?.id === filters.location) &&
          (!filters.status || person.status === filters.status),
      )
      .sort((a, b) =>
        sort === 'recent'
          ? new Date(b.joinedAt).getTime() - new Date(a.joinedAt).getTime()
          : fullName(a).localeCompare(fullName(b)),
      );
  }, [people, filters, sort]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount);
  const visible = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const changeFilters = useCallback((next: Partial<PeopleFilters>) => {
    setFilters((current) => ({ ...current, ...next }));
    setPage(1);
  }, []);

  const createEmployee = useCallback(
    async (raw: Record<string, FormDataEntryValue>) => {
      await apiRequest('/people', {
        method: 'POST',
        body: JSON.stringify({ ...raw, managerId: raw.managerId || undefined, role: 'EMPLOYEE', scope: 'SELF' }),
      });
      await load();
    },
    [load],
  );

  return {
    people,
    departments,
    locations,
    teams,
    loading,
    error,
    filters,
    changeFilters,
    clearFilters: () => changeFilters(NO_FILTERS),
    sort,
    setSort,
    page: safePage,
    setPage,
    pageCount,
    visible,
    total: filtered.length,
    reload: load,
    createEmployee,
  };
}

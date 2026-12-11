'use client';

import { useEffect, useMemo, useState } from 'react';
import type { Department, Location, Person, Team } from '../shared/admin-types';
import { Drawer, ErrorState, LoadingState, Tabs } from '../../ui-foundation';
import type { RoleName } from '../workspace/workspace-role';
import { HrEmployeeRecords } from '../hr/hr-employee-records';
import { ContactForm } from './contact-form';
import { EmploymentForm } from './employment-form';
import { PersonHistory, PersonOverview } from './person-overview';
import { StatutoryForm } from './statutory-form';
import { usePersonDetail } from './use-person-detail';

type TabId = 'overview' | 'employment' | 'contact' | 'payroll' | 'records' | 'history';

export function PersonDrawer({
  personId,
  summary,
  role,
  people,
  departments,
  teams,
  locations,
  onChanged,
  onClose,
}: {
  personId: string | null;
  summary: Person | null;
  role: RoleName;
  people: Person[];
  departments: Department[];
  teams: Team[];
  locations: Location[];
  onChanged: () => Promise<void>;
  onClose: () => void;
}) {
  const canEdit = role === 'HR';
  const detail = usePersonDetail(personId, onChanged);
  const [tab, setTab] = useState<TabId>('overview');
  useEffect(() => setTab('overview'), [personId]);

  const tabs = useMemo(
    () => [
      { value: 'overview' as const, label: 'Overview' },
      { value: 'employment' as const, label: 'Employment' },
      ...(canEdit || role === 'Employee' ? [{ value: 'contact' as const, label: 'Contact' }] : []),
      ...(canEdit
        ? [
            { value: 'payroll' as const, label: 'Payroll identity' },
            { value: 'records' as const, label: 'Records' },
          ]
        : []),
      { value: 'history' as const, label: 'History' },
    ],
    [canEdit, role],
  );
  const person = detail.person;
  const name = person
    ? `${person.firstName} ${person.lastName}`
    : summary
      ? `${summary.firstName} ${summary.lastName}`
      : 'Employee';

  return (
    <Drawer
      open={Boolean(personId)}
      title={name}
      description={person ? `${person.jobTitle} · ${person.employeeNumber}` : undefined}
      onClose={onClose}
    >
      <div className="person-drawer">
        <Tabs label="Employee record sections" tabs={tabs} value={tab} onChange={setTab} />
        {detail.loading && !person ? (
          <LoadingState title="Opening employee record" compact />
        ) : detail.error ? (
          <ErrorState title="This record could not be opened" description={detail.error} compact />
        ) : person ? (
          <>
            {tab === 'overview' && <PersonOverview person={person} />}
            {tab === 'employment' && (
              <EmploymentForm
                key={person.id}
                person={person}
                people={people}
                departments={departments}
                teams={teams}
                locations={locations}
                canEdit={canEdit}
                onSave={detail.saveEmployment}
              />
            )}
            {tab === 'contact' && (
              <ContactForm key={person.id} person={person} canEdit={canEdit} onSave={detail.saveContact} />
            )}
            {tab === 'payroll' && <StatutoryForm key={person.id} person={person} onSave={detail.saveStatutory} />}
            {tab === 'records' && <HrEmployeeRecords employeeId={person.id} employeeName={name} />}
            {tab === 'history' && <PersonHistory person={person} />}
          </>
        ) : null}
      </div>
    </Drawer>
  );
}

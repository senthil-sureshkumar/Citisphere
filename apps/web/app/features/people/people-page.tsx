'use client';

import { useState } from 'react';
import { Plus } from 'lucide-react';
import { AppButton, ErrorState, FeedbackSurface, LoadingState, PageHeader } from '../../ui-foundation';
import type { RoleName } from '../workspace/workspace-role';
import { CreateEmployeeForm } from './create-employee-form';
import { PeopleFilterBar } from './people-filters';
import { PeopleTable } from './people-table';
import { PersonDrawer } from './person-drawer';
import { usePeopleDirectory } from './use-people-directory';
import '../shared/record-form.css';
import './people.css';

export function PeopleRecordsPage({ role }: { role: RoleName }) {
  const directory = usePeopleDirectory();
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState('');

  if (directory.loading && !directory.people.length)
    return <LoadingState title="Loading people directory" description="Reading permitted employee records." />;
  if (directory.error && !directory.people.length)
    return (
      <ErrorState
        title="People directory could not be loaded"
        description={directory.error}
        action={<AppButton onClick={() => void directory.reload()}>Try again</AppButton>}
      />
    );
  const opened = directory.people.find((person) => person.id === openId) ?? null;
  return (
    <section className="page-surface people-page">
      <PageHeader
        eyebrow="Employee system of record"
        title="People directory"
        description="Search, review and maintain trusted employment records with scoped access and a complete history."
        action={
          role === 'HR' ? (
            <AppButton onClick={() => setCreating(true)}>
              <Plus size={17} /> Add employee
            </AppButton>
          ) : undefined
        }
      />
      <FeedbackSurface message={notice} tone="success" />
      <FeedbackSurface message={directory.error} tone="error" />
      <PeopleFilterBar
        filters={directory.filters}
        sort={directory.sort}
        total={directory.total}
        departments={directory.departments}
        teams={directory.teams}
        locations={directory.locations}
        onChange={directory.changeFilters}
        onSort={directory.setSort}
      />
      <PeopleTable
        rows={directory.visible}
        total={directory.total}
        page={directory.page}
        pageCount={directory.pageCount}
        selectedId={openId}
        onOpen={(person) => setOpenId(person.id)}
        onPage={directory.setPage}
        onClear={directory.clearFilters}
      />
      <PersonDrawer
        personId={openId}
        summary={opened}
        role={role}
        people={directory.people}
        departments={directory.departments}
        teams={directory.teams}
        locations={directory.locations}
        onChanged={directory.reload}
        onClose={() => setOpenId(null)}
      />
      {role === 'HR' && (
        <CreateEmployeeForm
          open={creating}
          departments={directory.departments}
          teams={directory.teams}
          people={directory.people}
          onClose={() => setCreating(false)}
          onCreate={async (raw) => {
            await directory.createEmployee(raw);
            setNotice('Employee created. Their secure activation invitation is queued.');
          }}
        />
      )}
    </section>
  );
}

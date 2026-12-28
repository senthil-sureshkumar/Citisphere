'use client';

import { plural } from '../shared/format';
import { useCallback, useEffect, useState } from 'react';
import { Building2, MapPin, Plus, UsersRound } from 'lucide-react';
import { apiGet, apiRequest } from '../../api';
import type { Department, Location, Team } from '../shared/admin-types';
import { Feedback, Loading, PageHeading, StructureRow } from '../shared/admin-workflow-ui';
import { Tabs } from '../../ui-foundation';
import type { RoleName } from '../workspace/workspace-role';

export function OrganizationStructurePage({
  role,
  mode = 'structure',
}: {
  role: RoleName;
  mode?: 'structure' | 'departments';
}) {
  const canEdit = role === 'HR';
  const [departments, setDepartments] = useState<Department[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [tab, setTab] = useState<'departments' | 'teams' | 'locations'>('departments');
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(true);
  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [d, l, t] = await Promise.all([
        apiGet<Department[]>('/organization/departments'),
        apiGet<Location[]>('/organization/locations'),
        apiGet<Team[]>('/organization/teams'),
      ]);
      setDepartments(d);
      setLocations(l);
      setTeams(t);
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to load organization structure');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  async function create(event: React.FormEvent<HTMLFormElement>, path: string) {
    event.preventDefault();
    // Keep the form: React clears event.currentTarget once the handler has awaited.
    const form = event.currentTarget;
    try {
      setFailed(false);
      await apiRequest(path, {
        method: 'POST',
        body: JSON.stringify(Object.fromEntries(new FormData(form))),
      });
      form.reset();
      setMessage('Organization structure updated.');
      await load();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to create record');
    }
  }
  async function remove(path: string, label: string) {
    if (!window.confirm(`Delete ${label}? This is allowed only when it is not in use.`)) return;
    try {
      setFailed(false);
      await apiRequest(path, { method: 'DELETE' });
      setMessage(`${label} deleted.`);
      await load();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to delete record');
    }
  }
  async function update(path: string, data: Record<string, unknown>) {
    try {
      setFailed(false);
      await apiRequest(path, { method: 'PATCH', body: JSON.stringify(data) });
      setMessage('Organization structure updated.');
      await load();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to update record');
      throw error;
    }
  }
  if (loading) return <Loading />;
  return (
    <section className={`page-surface admin-workflow ${mode === 'departments' ? 'department-directory' : ''}`}>
      <PageHeading
        eyebrow={mode === 'departments' ? 'Scope-aware organization' : 'Company design'}
        title={mode === 'departments' ? 'Organization at a glance' : 'Organization structure'}
        copy={
          mode === 'departments'
            ? 'Compare department size, team structure and locations, then inspect the authorized people directory below.'
            : 'Maintain departments, teams and work locations from one governed workspace.'
        }
      />
      <Feedback message={message} error={failed} />
      {mode === 'departments' && (
        <div className="department-summary">
          {[
            ['Departments', departments.length, 'Organizational units'],
            ['Teams', teams.length, 'Delivery groups'],
            ['Locations', locations.length, 'Working locations'],
            ['People', departments.reduce((sum, item) => sum + (item._count?.employees ?? 0), 0), 'Visible in scope'],
          ].map(([label, value, note], index) => (
            <article key={String(label)}>
              <span className={['blue', 'green', 'orange', 'blue'][index]}>
                {index === 1 ? <UsersRound size={18} /> : index === 2 ? <MapPin size={18} /> : <Building2 size={18} />}
              </span>
              <small>{label}</small>
              <b>{value}</b>
              <em>{note}</em>
            </article>
          ))}
        </div>
      )}
      {mode === 'structure' && (
        <Tabs
          label="Organization structure"
          value={tab}
          onChange={setTab}
          tabs={[
            { value: 'departments', label: 'Departments', count: departments.length },
            { value: 'teams', label: 'Teams', count: teams.length },
            { value: 'locations', label: 'Locations', count: locations.length },
          ]}
        />
      )}
      <div className={`structure-grid ${mode === 'structure' ? 'structure-tabbed' : ''}`}>
        <section hidden={mode === 'structure' && tab !== 'departments'}>
          <header>
            <span>
              <Building2 size={19} />
            </span>
            <div>
              <h3>Departments</h3>
              <p>{departments.length} organizational units</p>
            </div>
          </header>
          {canEdit && (
            <details className="structure-create-disclosure">
              <summary>
                <Plus size={17} />
                Add department
              </summary>
              <form onSubmit={(event) => void create(event, '/organization/departments')}>
                <input name="code" placeholder="Code" required pattern="[A-Za-z0-9_-]{2,20}" />
                <input name="name" placeholder="Department name" required />
                <button aria-label="Add department">
                  <Plus size={17} />
                </button>
              </form>
            </details>
          )}
          <div>
            {departments.map((item) => (
              <StructureRow
                key={item.id}
                title={item.name}
                meta={`${item.code} · ${plural(item._count?.employees ?? 0, 'person', 'people')} · ${plural(item._count?.teams ?? 0, 'team')}`}
                canEdit={canEdit}
                onRename={(name) => update(`/organization/departments/${item.id}`, { name })}
                onDelete={() => remove(`/organization/departments/${item.id}`, item.name)}
              />
            ))}
          </div>
        </section>
        <section hidden={mode === 'structure' && tab !== 'teams'}>
          <header>
            <span>
              <UsersRound size={19} />
            </span>
            <div>
              <h3>Teams</h3>
              <p>{teams.length} delivery groups</p>
            </div>
          </header>
          {canEdit && (
            <details className="structure-create-disclosure">
              <summary>
                <Plus size={17} />
                Add team
              </summary>
              <form className="team-create" onSubmit={(event) => void create(event, '/organization/teams')}>
                <input name="code" placeholder="Code" required pattern="[A-Za-z0-9_-]{2,20}" />
                <input name="name" placeholder="Team name" required />
                <select name="departmentId" required>
                  <option value="">Department</option>
                  {departments.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
                <button aria-label="Add team">
                  <Plus size={17} />
                </button>
              </form>
            </details>
          )}
          <div>
            {teams.map((item) => (
              <StructureRow
                key={item.id}
                title={item.name}
                meta={`${item.code} · ${item.department?.name} · ${plural(item._count?.employees ?? 0, 'person', 'people')}`}
                canEdit={canEdit}
                active={item.active}
                onRename={(name) => update(`/organization/teams/${item.id}`, { name })}
                onToggle={() => update(`/organization/teams/${item.id}`, { active: !item.active })}
                onDelete={() => remove(`/organization/teams/${item.id}`, item.name)}
              />
            ))}
          </div>
        </section>
        <section hidden={mode === 'structure' && tab !== 'locations'}>
          <header>
            <span>
              <MapPin size={19} />
            </span>
            <div>
              <h3>Locations</h3>
              <p>{locations.length} working locations</p>
            </div>
          </header>
          {canEdit && (
            <details className="structure-create-disclosure">
              <summary>
                <Plus size={17} />
                Add location
              </summary>
              <form className="location-create" onSubmit={(event) => void create(event, '/organization/locations')}>
                <input name="code" placeholder="Code" required pattern="[A-Za-z0-9_-]{2,20}" />
                <input name="name" placeholder="Location name" required />
                <input name="city" placeholder="City" required />
                <input name="country" placeholder="Country" required />
                <button aria-label="Add location">
                  <Plus size={17} />
                </button>
              </form>
            </details>
          )}
          <div>
            {locations.map((item) => (
              <StructureRow
                key={item.id}
                title={item.name}
                meta={`${item.city}, ${item.country} · ${plural(item._count?.employees ?? 0, 'person', 'people')}`}
                canEdit={canEdit}
                active={item.active}
                onRename={(name) => update(`/organization/locations/${item.id}`, { name })}
                onToggle={() => update(`/organization/locations/${item.id}`, { active: !item.active })}
                onDelete={() => remove(`/organization/locations/${item.id}`, item.name)}
              />
            ))}
          </div>
        </section>
      </div>
    </section>
  );
}

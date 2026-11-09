'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Building2, Clock3, PencilLine, Plus, Save, UserRound } from 'lucide-react';
import { apiFileUrl, apiGet, apiRequest } from './api';
import { PearlDateInput } from './pearl-controls';

import type { Department, Location, Person, Team } from './admin-types';
import {
  AppButton,
  Avatar,
  EmptyState,
  ErrorState,
  FeedbackSurface,
  FilterBar,
  LoadingState,
  PageHeader,
  ProfileSummary,
  SearchField,
  Select,
  StatusBadge,
  formatStatus,
} from './ui-foundation';
import type { RoleName } from './workspace-role';
import { HrEmployeeRecords } from './hr-employee-records';

export function PeopleRecordsPage({ role }: { role: RoleName }) {
  const canEdit = role === 'HR';
  const [people, setPeople] = useState<Person[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [selected, setSelected] = useState<Person | null>(null);
  const [query, setQuery] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [teamFilter, setTeamFilter] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [sort, setSort] = useState<'name' | 'recent'>('name');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createDepartmentId, setCreateDepartmentId] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    setFailed(false);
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
      setMessage('');
      if (!selectedId && p[0]) setSelectedId(p[0].id);
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to load people records');
    } finally {
      setLoading(false);
    }
  }, [selectedId]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (!selectedId) {
      setSelected(null);
      return;
    }
    void apiGet<Person>(`/people/${selectedId}`)
      .then(setSelected)
      .catch((error) => {
        setFailed(true);
        setMessage(error instanceof Error ? error.message : 'Unable to open employee record');
      });
  }, [selectedId]);
  const filtered = useMemo(
    () =>
      people
        .filter(
          (person) =>
            `${person.firstName} ${person.lastName} ${person.employeeNumber} ${person.jobTitle} ${person.department?.name ?? ''} ${person.team?.name ?? ''}`
              .toLowerCase()
              .includes(query.toLowerCase()) &&
            (!departmentFilter || person.department?.id === departmentFilter) &&
            (!teamFilter || person.team?.id === teamFilter) &&
            (!locationFilter || person.location?.id === locationFilter) &&
            (!statusFilter || person.status === statusFilter),
        )
        .sort((a, b) =>
          sort === 'recent'
            ? new Date(b.joinedAt).getTime() - new Date(a.joinedAt).getTime()
            : `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`),
        ),
    [people, query, departmentFilter, teamFilter, locationFilter, statusFilter, sort],
  );
  const pageSize = 8;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  useEffect(() => setPage(1), [query, departmentFilter, teamFilter, locationFilter, statusFilter, sort]);
  const compatibleTeams = useMemo(
    () => teams.filter((team) => team.departmentId === (selected?.departmentId ?? selected?.department?.id)),
    [teams, selected],
  );
  async function saveEmployment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    const form = event.currentTarget;
    const raw = Object.fromEntries(new FormData(form));
    try {
      setFailed(false);
      await apiRequest(`/people/${selected.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...raw,
          departmentId: raw.departmentId || null,
          managerId: raw.managerId || null,
          locationId: raw.locationId || null,
          teamId: raw.teamId || null,
          effectiveAt: new Date(String(raw.effectiveAt)).toISOString(),
        }),
      });
      setMessage('Employment record updated with a permanent change-history entry.');
      await load();
      setSelected(await apiGet<Person>(`/people/${selected.id}`));
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to save employee record');
    }
  }
  async function saveContact(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    try {
      setFailed(false);
      const raw = Object.fromEntries(new FormData(event.currentTarget));
      await apiRequest(`/people/${selected.id}/contact`, { method: 'PUT', body: JSON.stringify(raw) });
      setMessage('Private contact details updated and audited.');
      setSelected(await apiGet<Person>(`/people/${selected.id}`));
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to save contact details');
    }
  }
  async function saveStatutory(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected) return;
    try {
      setFailed(false);
      const raw = Object.fromEntries(new FormData(event.currentTarget));
      await apiRequest(`/people/${selected.id}/statutory`, {
        method: 'PUT',
        body: JSON.stringify({
          ...raw,
          probationEndDate: raw.probationEndDate || null,
          panNumber: raw.panNumber || null,
          uanNumber: raw.uanNumber || null,
          esicNumber: raw.esicNumber || null,
          bankAccountLast4: raw.bankAccountLast4 || null,
          bankIfsc: raw.bankIfsc || null,
        }),
      });
      setMessage('Indian statutory and payroll identity updated securely.');
      setSelected(await apiGet<Person>(`/people/${selected.id}`));
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to save statutory details');
    }
  }
  async function createEmployee(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    try {
      setFailed(false);
      const raw = Object.fromEntries(new FormData(form));
      await apiRequest('/people', {
        method: 'POST',
        body: JSON.stringify({ ...raw, managerId: raw.managerId || undefined, role: 'EMPLOYEE', scope: 'SELF' }),
      });
      form.reset();
      setCreateDepartmentId('');
      setCreating(false);
      await load();
      setMessage('Employee created. Their secure activation invitation is queued.');
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to create employee');
    }
  }
  if (loading && !people.length)
    return <LoadingState title="Loading people directory" description="Reading permitted employee records." />;
  if (failed && !people.length)
    return (
      <ErrorState
        title="People directory could not be loaded"
        description={message || 'The authorized employee records are temporarily unavailable.'}
        action={<AppButton onClick={() => void load()}>Try again</AppButton>}
      />
    );
  return (
    <section className="page-surface admin-workflow">
      <PageHeader
        eyebrow="Employee system of record"
        title="People directory"
        description="Search, review and maintain trusted employment records with scoped access and a complete history."
        action={
          canEdit ? (
            <AppButton onClick={() => setCreating((value) => !value)}>
              <Plus size={17} />
              {creating ? 'Close form' : 'Add employee'}
            </AppButton>
          ) : undefined
        }
      />
      <FeedbackSurface message={message} tone={failed ? 'error' : 'success'} />
      {creating && (
        <form className="admin-form create-person" onSubmit={createEmployee}>
          <h3>Invite a new employee</h3>
          <p>The account starts in preboarding and receives a secure activation invitation.</p>
          <label>
            Employee number
            <input name="employeeNumber" required />
          </label>
          <label>
            First name
            <input name="firstName" required />
          </label>
          <label>
            Last name
            <input name="lastName" required />
          </label>
          <label>
            Work email
            <input name="workEmail" type="email" required />
          </label>
          <label>
            Job title
            <input name="jobTitle" required />
          </label>
          <label>
            Department
            <select
              name="departmentId"
              value={createDepartmentId}
              onChange={(event) => setCreateDepartmentId(event.target.value)}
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
                .filter((item) => !createDepartmentId || item.departmentId === createDepartmentId)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {item.department?.name ?? 'Department'}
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
          <button className="admin-primary">
            <Plus size={16} />
            Create and invite
          </button>
        </form>
      )}
      <div className="people-workbench">
        <aside>
          <SearchField
            className="admin-search"
            aria-label="Search people"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name, title or ID"
          />
          <FilterBar
            result={
              <>
                <b>{filtered.length}</b> people in your permitted scope
              </>
            }
          >
            <Select
              aria-label="Filter by department"
              value={departmentFilter}
              onChange={(event) => {
                setDepartmentFilter(event.target.value);
                setTeamFilter('');
              }}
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
              value={teamFilter}
              onChange={(event) => setTeamFilter(event.target.value)}
            >
              <option value="">All teams</option>
              {teams
                .filter((item) => !departmentFilter || item.departmentId === departmentFilter)
                .map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name}
                  </option>
                ))}
            </Select>
            <Select
              aria-label="Filter by location"
              value={locationFilter}
              onChange={(event) => setLocationFilter(event.target.value)}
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
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
            >
              <option value="">All statuses</option>
              {['PREBOARDING', 'ACTIVE', 'LEAVE_OF_ABSENCE', 'OFFBOARDED'].map((value) => (
                <option key={value} value={value}>
                  {formatStatus(value)}
                </option>
              ))}
            </Select>
            <Select
              aria-label="Sort employees"
              value={sort}
              onChange={(event) => setSort(event.target.value as 'name' | 'recent')}
            >
              <option value="name">Name A–Z</option>
              <option value="recent">Newest joiners</option>
            </Select>
          </FilterBar>
          <div className="people-list">
            {visible.map((person) => (
              <button
                key={person.id}
                className={selectedId === person.id ? 'active' : ''}
                onClick={() => setSelectedId(person.id)}
              >
                <Avatar name={`${person.firstName} ${person.lastName}`} size="small" />
                <div>
                  <b>
                    {person.firstName} {person.lastName}
                  </b>
                  <small title={person.jobTitle}>{person.jobTitle}</small>
                  <em title={`${person.department?.name ?? 'Unassigned'} · ${person.employeeNumber}`}>
                    {person.department?.name ?? 'Unassigned'} · {person.employeeNumber}
                  </em>
                </div>
                <StatusBadge status={person.status} />
              </button>
            ))}
            {!visible.length && (
              <EmptyState
                compact
                title="No employees match these filters"
                description="Adjust search or filter criteria to see more permitted records."
              />
            )}
          </div>
          <div className="directory-pagination">
            <AppButton variant="ghost" disabled={page === 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>
              Previous
            </AppButton>
            <span>
              Page {page} of {pageCount}
            </span>
            <AppButton
              variant="ghost"
              disabled={page === pageCount}
              onClick={() => setPage((value) => Math.min(pageCount, value + 1))}
            >
              Next
            </AppButton>
          </div>
        </aside>
        <main>
          {selected ? (
            <>
              <ProfileSummary
                name={`${selected.firstName} ${selected.lastName}`}
                designation={selected.jobTitle}
                department={selected.department?.name ?? 'Unassigned'}
                team={selected.team?.name}
                status={selected.status}
                imageUrl={
                  selected.profilePhoto
                    ? apiFileUrl(
                        `/profile/photo/${selected.id}?v=${encodeURIComponent(selected.profilePhoto.updatedAt)}`,
                      )
                    : undefined
                }
                metadata={
                  <small>
                    {selected.employeeNumber} · {selected.workEmail}
                  </small>
                }
              />
              <dl className="people-detail-facts" aria-label="Employee overview">
                <div>
                  <dt>Organization</dt>
                  <dd>{selected.organization?.name ?? 'Current organization'}</dd>
                </div>
                <div>
                  <dt>Department / team</dt>
                  <dd>
                    {selected.department?.name ?? 'Unassigned'} · {selected.team?.name ?? 'No team'}
                  </dd>
                </div>
                <div>
                  <dt>Location</dt>
                  <dd>{selected.location?.name ?? 'Not assigned'}</dd>
                </div>
                <div>
                  <dt>Manager</dt>
                  <dd>
                    {selected.manager ? `${selected.manager.firstName} ${selected.manager.lastName}` : 'Not assigned'}
                  </dd>
                </div>
                <div>
                  <dt>Joined</dt>
                  <dd>{new Date(selected.joinedAt).toLocaleDateString()}</dd>
                </div>
                <div>
                  <dt>Date of birth</dt>
                  <dd>{selected.dateOfBirth ? new Date(selected.dateOfBirth).toLocaleDateString() : 'Not recorded'}</dd>
                </div>
              </dl>
              {role === 'HR' && (
                <HrEmployeeRecords
                  employeeId={selected.id}
                  employeeName={`${selected.firstName} ${selected.lastName}`}
                />
              )}
              <form className="admin-form" onSubmit={saveEmployment}>
                <div className="form-title">
                  <PencilLine size={18} />
                  <div>
                    <h3>Employment details</h3>
                    <p>Changes require a business reason and effective date.</p>
                  </div>
                </div>
                <label>
                  First name
                  <input name="firstName" defaultValue={selected.firstName} disabled={!canEdit} />
                </label>
                <label>
                  Last name
                  <input name="lastName" defaultValue={selected.lastName} disabled={!canEdit} />
                </label>
                <label>
                  Job title
                  <input name="jobTitle" defaultValue={selected.jobTitle} disabled={!canEdit} />
                </label>
                <label>
                  Status
                  <select name="status" defaultValue={selected.status} disabled={!canEdit}>
                    {['PREBOARDING', 'ACTIVE', 'LEAVE_OF_ABSENCE', 'OFFBOARDED'].map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Department
                  <select
                    name="departmentId"
                    defaultValue={selected.departmentId ?? selected.department?.id ?? ''}
                    disabled={!canEdit}
                  >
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
                  <select name="teamId" defaultValue={selected.teamId ?? selected.team?.id ?? ''} disabled={!canEdit}>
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
                  <select
                    name="locationId"
                    defaultValue={selected.locationId ?? selected.location?.id ?? ''}
                    disabled={!canEdit}
                  >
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
                  <select
                    name="managerId"
                    defaultValue={selected.managerId ?? selected.manager?.id ?? ''}
                    disabled={!canEdit}
                  >
                    <option value="">No manager</option>
                    {people
                      .filter((item) => item.id !== selected.id)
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
                    <button className="admin-primary">
                      <Save size={16} />
                      Save employment record
                    </button>
                  </>
                )}
              </form>
              {(canEdit || role === 'Employee') && (
                <form className="admin-form" onSubmit={saveContact}>
                  <div className="form-title">
                    <UserRound size={18} />
                    <div>
                      <h3>Private contact details</h3>
                      <p>Visible only to the employee and authorized People Operations staff.</p>
                    </div>
                  </div>
                  <label>
                    Personal email
                    <input name="personalEmail" type="email" defaultValue={selected.personalEmail ?? ''} />
                  </label>
                  <label>
                    Phone
                    <input name="phone" defaultValue={selected.phone ?? ''} />
                  </label>
                  <label>
                    Address
                    <input name="addressLine" defaultValue={selected.addressLine ?? ''} />
                  </label>
                  <label>
                    City
                    <input name="city" defaultValue={selected.city ?? ''} />
                  </label>
                  <label>
                    Emergency contact
                    <input name="emergencyContactName" defaultValue={selected.emergencyContactName ?? ''} />
                  </label>
                  <label>
                    Emergency phone
                    <input name="emergencyContactPhone" defaultValue={selected.emergencyContactPhone ?? ''} />
                  </label>
                  <label className="full">
                    Reason
                    <input
                      name="reason"
                      required
                      defaultValue={canEdit ? 'HR-verified contact update' : 'Employee self-service update'}
                    />
                  </label>
                  <button className="admin-primary">
                    <Save size={16} />
                    Save private details
                  </button>
                </form>
              )}
              {canEdit && (
                <form className="admin-form statutory-form" onSubmit={saveStatutory}>
                  <div className="form-title">
                    <Building2 size={18} />
                    <div>
                      <h3>India employment and payroll identity</h3>
                      <p>Protected statutory identifiers are masked after saving and excluded from executive access.</p>
                    </div>
                  </div>
                  <label>
                    Employment type
                    <select name="employmentType" defaultValue={selected.employmentType ?? 'PERMANENT'}>
                      {['PERMANENT', 'PROBATION', 'CONTRACT', 'CONSULTANT', 'INTERN', 'APPRENTICE'].map((value) => (
                        <option key={value}>{value}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Probation end
                    <PearlDateInput
                      name="probationEndDate"
                      defaultValue={selected.probationEndDate?.slice(0, 10) ?? ''}
                      ariaLabel="Choose probation end date"
                    />
                  </label>
                  <label>
                    PAN
                    <input
                      name="panNumber"
                      placeholder={selected.panNumber ?? 'ABCDE1234F'}
                      pattern="[A-Z]{5}[0-9]{4}[A-Z]"
                      maxLength={10}
                    />
                  </label>
                  <label>
                    UAN
                    <input
                      name="uanNumber"
                      placeholder={selected.uanNumber ?? '12 digits'}
                      pattern="[0-9]{12}"
                      inputMode="numeric"
                      maxLength={12}
                    />
                  </label>
                  <label>
                    ESIC IP number
                    <input
                      name="esicNumber"
                      placeholder={selected.esicNumber ?? '10 digits'}
                      pattern="[0-9]{10}"
                      inputMode="numeric"
                      maxLength={10}
                    />
                  </label>
                  <label>
                    Income-tax regime
                    <select name="taxRegime" defaultValue={selected.taxRegime ?? 'NEW'}>
                      <option value="NEW">New regime</option>
                      <option value="OLD">Old regime</option>
                    </select>
                  </label>
                  <label>
                    Bank account last four
                    <input
                      name="bankAccountLast4"
                      defaultValue={selected.bankAccountLast4 ?? ''}
                      pattern="[0-9]{4}"
                      inputMode="numeric"
                      maxLength={4}
                    />
                  </label>
                  <label>
                    IFSC code
                    <input
                      name="bankIfsc"
                      placeholder={selected.bankIfsc ?? 'HDFC0001234'}
                      pattern="[A-Z]{4}0[A-Z0-9]{6}"
                      maxLength={11}
                    />
                  </label>
                  <label className="full">
                    Reason
                    <input name="reason" required defaultValue="HR-verified statutory update" />
                  </label>
                  <button className="admin-primary">
                    <Save size={16} />
                    Save protected records
                  </button>
                </form>
              )}
              <div className="change-history">
                <div className="form-title">
                  <Clock3 size={18} />
                  <div>
                    <h3>Employment history</h3>
                    <p>Immutable, dated changes made to this employee record.</p>
                  </div>
                </div>
                {selected.changes?.length ? (
                  selected.changes.map((change) => (
                    <article key={change.id}>
                      <span />
                      <div>
                        <b>{formatStatus(change.changeType)}</b>
                        <p>{change.reason}</p>
                        <small>
                          Effective {new Date(change.effectiveAt).toLocaleDateString()} · recorded{' '}
                          {new Date(change.createdAt).toLocaleString()}
                        </small>
                      </div>
                    </article>
                  ))
                ) : (
                  <div className="admin-empty">No recorded changes yet.</div>
                )}
              </div>
            </>
          ) : (
            <div className="admin-empty">Select an employee to open their record.</div>
          )}
        </main>
      </div>
    </section>
  );
}

export { MyProfilePage } from './employee-profile';

export { OrganizationStructurePage } from './organization-structure';

export { CompanySettingsPage } from './company-settings';

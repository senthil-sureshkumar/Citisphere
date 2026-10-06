'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  Clock3,
  MapPin,
  PencilLine,
  Plus,
  Save,
  Search,
  Trash2,
  UserRound,
  UsersRound,
} from 'lucide-react';
import { apiGet, apiRequest } from './api';
import { PearlDateInput } from './pearl-controls';

type RoleName = 'Employee' | 'HR' | 'Executive';
type Count = { employees: number; teams?: number; jobOpenings?: number };
type Department = { id: string; code: string; name: string; _count?: Count };
type Location = {
  id: string;
  code: string;
  name: string;
  city: string;
  country: string;
  active: boolean;
  _count?: { employees: number };
};
type Team = {
  id: string;
  code: string;
  name: string;
  active: boolean;
  departmentId: string;
  department?: { id: string; name: string };
  _count?: { employees: number };
};
type Change = {
  id: string;
  changeType: string;
  reason: string;
  effectiveAt: string;
  createdAt: string;
  actor?: { email: string; employee?: { firstName: string; lastName: string } | null };
};
type Person = {
  id: string;
  employeeNumber: string;
  firstName: string;
  lastName: string;
  workEmail: string;
  jobTitle: string;
  status: string;
  joinedAt: string;
  departmentId?: string | null;
  managerId?: string | null;
  locationId?: string | null;
  teamId?: string | null;
  personalEmail?: string | null;
  phone?: string | null;
  addressLine?: string | null;
  city?: string | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  employmentType?: string;
  probationEndDate?: string | null;
  panNumber?: string | null;
  uanNumber?: string | null;
  esicNumber?: string | null;
  taxRegime?: string;
  bankAccountLast4?: string | null;
  bankIfsc?: string | null;
  department: { id: string; name: string } | null;
  location?: { id: string; name: string } | null;
  team?: { id: string; name: string } | null;
  manager: { id: string; firstName: string; lastName: string } | null;
  changes?: Change[];
};
type Settings = {
  id: string;
  name: string;
  slug: string;
  timezone: string;
  locale: string;
  currency: string;
  primaryColor: string;
  status: string;
  createdAt: string;
  legalName?: string | null;
  registeredState?: string | null;
  corporateIdentityNumber?: string | null;
  panNumber?: string | null;
  tanNumber?: string | null;
  providentFundCode?: string | null;
  esicEmployerCode?: string | null;
};

function PageHeading({
  eyebrow,
  title,
  copy,
  action,
}: {
  eyebrow: string;
  title: string;
  copy: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="admin-page-heading">
      <div>
        <p>{eyebrow}</p>
        <h2>{title}</h2>
        <span>{copy}</span>
      </div>
      {action}
    </div>
  );
}
function Feedback({ message, error = false }: { message: string; error?: boolean }) {
  return message ? (
    <div className={`admin-feedback ${error ? 'error' : ''}`}>
      {error ? null : <CheckCircle2 size={17} />}
      <span>{message}</span>
    </div>
  ) : null;
}
function Loading() {
  return (
    <div className="admin-loading">
      <i />
      <b>Loading company records…</b>
    </div>
  );
}
function formatStatus(value: string) {
  return value
    .toLowerCase()
    .replaceAll('_', ' ')
    .replace(/(^|\s)\S/g, (letter) => letter.toUpperCase());
}
function StructureRow({
  title,
  meta,
  canEdit,
  active,
  onRename,
  onToggle,
  onDelete,
}: {
  title: string;
  meta: string;
  canEdit: boolean;
  active?: boolean;
  onRename: (name: string) => Promise<void>;
  onToggle?: () => Promise<void>;
  onDelete: () => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(title);
  return (
    <article className="structure-row">
      <div>
        {editing ? <input value={name} onChange={(event) => setName(event.target.value)} autoFocus /> : <b>{title}</b>}
        <small>{meta}</small>
      </div>
      {canEdit && (
        <footer>
          {editing ? (
            <>
              <button onClick={() => void onRename(name).then(() => setEditing(false))} aria-label={`Save ${title}`}>
                <Save size={15} />
              </button>
              <button
                onClick={() => {
                  setName(title);
                  setEditing(false);
                }}
                aria-label="Cancel edit"
              >
                ×
              </button>
            </>
          ) : (
            <button onClick={() => setEditing(true)} aria-label={`Rename ${title}`}>
              <PencilLine size={15} />
            </button>
          )}
          {onToggle && (
            <button className="status-toggle" onClick={() => void onToggle()}>
              {active ? 'Active' : 'Inactive'}
            </button>
          )}
          <button className="delete-action" onClick={() => void onDelete()} aria-label={`Delete ${title}`}>
            <Trash2 size={16} />
          </button>
        </footer>
      )}
    </article>
  );
}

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
  const [statusFilter, setStatusFilter] = useState('');
  const [sort, setSort] = useState<'name' | 'recent'>('name');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [creating, setCreating] = useState(false);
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
            (!statusFilter || person.status === statusFilter),
        )
        .sort((a, b) =>
          sort === 'recent'
            ? new Date(b.joinedAt).getTime() - new Date(a.joinedAt).getTime()
            : `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`),
        ),
    [people, query, departmentFilter, teamFilter, statusFilter, sort],
  );
  const pageSize = 8;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  useEffect(() => setPage(1), [query, departmentFilter, teamFilter, statusFilter, sort]);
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
    try {
      setFailed(false);
      const raw = Object.fromEntries(new FormData(event.currentTarget));
      await apiRequest('/people', {
        method: 'POST',
        body: JSON.stringify({ ...raw, managerId: raw.managerId || undefined, role: 'EMPLOYEE', scope: 'SELF' }),
      });
      setMessage('Employee created. Their secure activation invitation is queued.');
      setCreating(false);
      event.currentTarget.reset();
      await load();
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to create employee');
    }
  }
  if (loading && !people.length) return <Loading />;
  return (
    <section className="page-surface admin-workflow">
      <PageHeading
        eyebrow="Employee system of record"
        title="People directory"
        copy="Search, review and maintain trusted employment records with scoped access and a complete history."
        action={
          canEdit ? (
            <button className="admin-primary" onClick={() => setCreating((value) => !value)}>
              <Plus size={17} />
              {creating ? 'Close form' : 'Add employee'}
            </button>
          ) : undefined
        }
      />
      <Feedback message={message} error={failed} />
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
            <select name="departmentId" required>
              <option value="">Choose department</option>
              {departments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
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
          <button className="admin-primary">
            <Plus size={16} />
            Create and invite
          </button>
        </form>
      )}
      <div className="people-workbench">
        <aside>
          <label className="admin-search">
            <Search size={17} />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search name, title or ID"
            />
          </label>
          <div className="people-directory-filters">
            <select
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
            </select>
            <select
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
            </select>
            <select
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
            </select>
            <select
              aria-label="Sort employees"
              value={sort}
              onChange={(event) => setSort(event.target.value as 'name' | 'recent')}
            >
              <option value="name">Name A–Z</option>
              <option value="recent">Newest joiners</option>
            </select>
          </div>
          <div className="directory-result-count">
            <b>{filtered.length}</b> people in your permitted scope
          </div>
          <div className="people-list">
            {visible.map((person) => (
              <button
                key={person.id}
                className={selectedId === person.id ? 'active' : ''}
                onClick={() => setSelectedId(person.id)}
              >
                <span>
                  {person.firstName[0]}
                  {person.lastName[0]}
                </span>
                <div>
                  <b>
                    {person.firstName} {person.lastName}
                  </b>
                  <small>{person.jobTitle}</small>
                  <em>
                    {person.department?.name ?? 'Unassigned'} · {person.employeeNumber}
                  </em>
                </div>
                <i>{formatStatus(person.status)}</i>
              </button>
            ))}
            {!visible.length && <div className="admin-empty">No employees match these filters.</div>}
          </div>
          <div className="directory-pagination">
            <button disabled={page === 1} onClick={() => setPage((value) => Math.max(1, value - 1))}>
              Previous
            </button>
            <span>
              Page {page} of {pageCount}
            </span>
            <button disabled={page === pageCount} onClick={() => setPage((value) => Math.min(pageCount, value + 1))}>
              Next
            </button>
          </div>
        </aside>
        <main>
          {selected ? (
            <>
              <div className="record-hero">
                <span>
                  {selected.firstName[0]}
                  {selected.lastName[0]}
                </span>
                <div>
                  <small>
                    {selected.employeeNumber} · {formatStatus(selected.status)}
                  </small>
                  <h3>
                    {selected.firstName} {selected.lastName}
                  </h3>
                  <p>
                    {selected.jobTitle} · {selected.workEmail}
                  </p>
                </div>
              </div>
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

export function MyProfilePage() {
  const [person, setPerson] = useState<Person | null>(null);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => apiGet<Person>('/profile/me').then(setPerson), []);
  useEffect(() => {
    void load().catch((error) => {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to load profile');
    });
  }, [load]);
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!person) return;
    try {
      setFailed(false);
      await apiRequest(`/people/${person.id}/contact`, {
        method: 'PUT',
        body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))),
      });
      await load();
      setMessage('Your contact details were saved securely.');
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to save profile');
    }
  }
  if (!person) return <Loading />;
  const facts = [
    ['Employee ID', person.employeeNumber],
    ['Work email', person.workEmail],
    ['Job title', person.jobTitle],
    ['Department', person.department?.name ?? 'Unassigned'],
    ['Team', person.team?.name ?? 'Unassigned'],
    ['Location', person.location?.name ?? 'Unassigned'],
    ['Manager', person.manager ? `${person.manager.firstName} ${person.manager.lastName}` : 'Unassigned'],
    ['Employment', formatStatus(person.employmentType ?? 'PERMANENT')],
    ['PAN', person.panNumber ?? 'Not provided'],
    ['UAN', person.uanNumber ?? 'Not provided'],
    ['ESIC', person.esicNumber ?? 'Not applicable'],
    ['Tax regime', person.taxRegime === 'OLD' ? 'Old regime' : 'New regime'],
    ['Bank account', person.bankAccountLast4 ? `Ending ${person.bankAccountLast4}` : 'Not provided'],
    ['Joined', new Date(person.joinedAt).toLocaleDateString()],
  ];
  return (
    <section className="page-surface admin-workflow">
      <PageHeading
        eyebrow="My employee record"
        title={`${person.firstName} ${person.lastName}`}
        copy="Review verified employment, Indian statutory and private contact information from one protected record."
      />
      <Feedback message={message} error={failed} />
      <div className="profile-facts india-profile-facts">
        {facts.map(([label, value]) => (
          <article key={label}>
            <small>{label}</small>
            <b>{value}</b>
            <em>
              {['PAN', 'UAN', 'ESIC', 'Bank account'].includes(label)
                ? 'Protected and masked'
                : 'Verified by People Operations'}
            </em>
          </article>
        ))}
      </div>
      <form className="admin-form personal-contact" onSubmit={save}>
        <div className="form-title">
          <UserRound size={18} />
          <div>
            <h3>Private contact information</h3>
            <p>Only you and authorized People Operations staff can access this section.</p>
          </div>
        </div>
        <label>
          Personal email
          <input name="personalEmail" type="email" defaultValue={person.personalEmail ?? ''} />
        </label>
        <label>
          Phone
          <input name="phone" defaultValue={person.phone ?? ''} />
        </label>
        <label>
          Address
          <input name="addressLine" defaultValue={person.addressLine ?? ''} />
        </label>
        <label>
          City
          <input name="city" defaultValue={person.city ?? ''} />
        </label>
        <label>
          Emergency contact
          <input name="emergencyContactName" defaultValue={person.emergencyContactName ?? ''} />
        </label>
        <label>
          Emergency phone
          <input name="emergencyContactPhone" defaultValue={person.emergencyContactPhone ?? ''} />
        </label>
        <input type="hidden" name="reason" value="Employee self-service update" />
        <button className="admin-primary">
          <Save size={16} />
          Save my details
        </button>
      </form>
    </section>
  );
}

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
    try {
      setFailed(false);
      await apiRequest(path, {
        method: 'POST',
        body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))),
      });
      event.currentTarget.reset();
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
        title={mode === 'departments' ? 'Departments' : 'Organization structure'}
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
      <div className="structure-grid">
        <section>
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
            <form onSubmit={(event) => void create(event, '/organization/departments')}>
              <input name="code" placeholder="Code" required pattern="[A-Za-z0-9_-]{2,20}" />
              <input name="name" placeholder="Department name" required />
              <button aria-label="Add department">
                <Plus size={17} />
              </button>
            </form>
          )}
          <div>
            {departments.map((item) => (
              <StructureRow
                key={item.id}
                title={item.name}
                meta={`${item.code} · ${item._count?.employees ?? 0} people · ${item._count?.teams ?? 0} teams`}
                canEdit={canEdit}
                onRename={(name) => update(`/organization/departments/${item.id}`, { name })}
                onDelete={() => remove(`/organization/departments/${item.id}`, item.name)}
              />
            ))}
          </div>
        </section>
        <section>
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
          )}
          <div>
            {teams.map((item) => (
              <StructureRow
                key={item.id}
                title={item.name}
                meta={`${item.code} · ${item.department?.name} · ${item._count?.employees ?? 0} people`}
                canEdit={canEdit}
                active={item.active}
                onRename={(name) => update(`/organization/teams/${item.id}`, { name })}
                onToggle={() => update(`/organization/teams/${item.id}`, { active: !item.active })}
                onDelete={() => remove(`/organization/teams/${item.id}`, item.name)}
              />
            ))}
          </div>
        </section>
        <section>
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
            <form className="location-create" onSubmit={(event) => void create(event, '/organization/locations')}>
              <input name="code" placeholder="Code" required pattern="[A-Za-z0-9_-]{2,20}" />
              <input name="name" placeholder="Location name" required />
              <input name="city" placeholder="City" required />
              <input name="country" placeholder="Country" required />
              <button aria-label="Add location">
                <Plus size={17} />
              </button>
            </form>
          )}
          <div>
            {locations.map((item) => (
              <StructureRow
                key={item.id}
                title={item.name}
                meta={`${item.city}, ${item.country} · ${item._count?.employees ?? 0} people`}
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

export function CompanySettingsPage({ role }: { role: RoleName }) {
  const canEdit = role === 'HR';
  const [settings, setSettings] = useState<Settings | null>(null);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void apiGet<Settings>('/organization/settings')
      .then(setSettings)
      .catch((error) => {
        setFailed(true);
        setMessage(error instanceof Error ? error.message : 'Unable to load company settings');
      });
  }, []);
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      setFailed(false);
      const updated = await apiRequest<Settings>('/organization/settings', {
        method: 'PATCH',
        body: JSON.stringify(Object.fromEntries(new FormData(event.currentTarget))),
      });
      setSettings(updated);
      setMessage('Company identity and India establishment settings were saved and audited.');
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : 'Unable to save company settings');
    }
  }
  if (!settings) return <Loading />;
  return (
    <section className="page-surface admin-workflow">
      <PageHeading
        eyebrow="India workspace governance"
        title="Company settings"
        copy={
          canEdit
            ? 'Maintain company identity, regional defaults and protected Indian establishment registrations.'
            : 'Review the governed company configuration. People Operations manages changes.'
        }
      />
      <Feedback message={message} error={failed} />
      <form className="settings-card" onSubmit={save}>
        <div className="settings-preview" style={{ '--company-color': settings.primaryColor } as React.CSSProperties}>
          <span>
            <Building2 size={25} />
          </span>
          <div>
            <small>ACTIVE INDIA WORKSPACE</small>
            <h3>{settings.name}</h3>
            <p>
              {settings.registeredState || 'Registration state not configured'} · {settings.slug}
            </p>
          </div>
        </div>
        <div className="settings-fields">
          <label>
            Display name
            <input name="name" defaultValue={settings.name} disabled={!canEdit} />
          </label>
          <label>
            Legal company name
            <input name="legalName" defaultValue={settings.legalName ?? ''} disabled={!canEdit} />
          </label>
          <label>
            Workspace code
            <input value={settings.slug} disabled />
            <small>Permanent identifier used by sign-in and integrations.</small>
          </label>
          <label>
            Registered state
            <input
              name="registeredState"
              defaultValue={settings.registeredState ?? ''}
              disabled={!canEdit}
              placeholder="Tamil Nadu"
            />
          </label>
          <label>
            Corporate identity number
            <input
              name="corporateIdentityNumber"
              defaultValue={settings.corporateIdentityNumber ?? ''}
              disabled={!canEdit}
              pattern="[A-Z0-9]{21}"
              maxLength={21}
            />
          </label>
          <label>
            Company PAN
            <input
              name="panNumber"
              defaultValue={settings.panNumber ?? ''}
              disabled={!canEdit}
              pattern="[A-Z]{5}[0-9]{4}[A-Z]"
              maxLength={10}
            />
          </label>
          <label>
            TAN
            <input
              name="tanNumber"
              defaultValue={settings.tanNumber ?? ''}
              disabled={!canEdit}
              pattern="[A-Z]{4}[0-9]{5}[A-Z]"
              maxLength={10}
            />
          </label>
          <label>
            EPFO establishment code
            <input name="providentFundCode" defaultValue={settings.providentFundCode ?? ''} disabled={!canEdit} />
          </label>
          <label>
            ESIC employer code
            <input name="esicEmployerCode" defaultValue={settings.esicEmployerCode ?? ''} disabled={!canEdit} />
          </label>
          <label>
            Time zone
            <input name="timezone" defaultValue={settings.timezone} disabled={!canEdit} placeholder="Asia/Kolkata" />
          </label>
          <label>
            Language and region
            <input
              name="locale"
              defaultValue={settings.locale}
              disabled={!canEdit}
              placeholder="en-IN"
              pattern="[a-z]{2}(-[A-Z]{2})?"
            />
          </label>
          <label>
            Currency
            <input
              name="currency"
              defaultValue={settings.currency}
              disabled={!canEdit}
              pattern="[A-Z]{3}"
              maxLength={3}
            />
          </label>
          <label>
            Brand color
            <div className="color-field">
              <input
                name="primaryColor"
                defaultValue={settings.primaryColor}
                disabled={!canEdit}
                pattern="#[0-9A-Fa-f]{6}"
              />
              <input type="color" value={settings.primaryColor} disabled />
            </div>
          </label>
        </div>
        {canEdit && (
          <footer>
            <span>Sensitive registration identifiers are masked outside People Operations.</span>
            <button className="admin-primary">
              <Save size={16} />
              Save company settings
            </button>
          </footer>
        )}
      </form>
    </section>
  );
}

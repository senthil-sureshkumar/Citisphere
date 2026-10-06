'use client';
import { PearlDateInput } from './pearl-controls';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  Download,
  FileText,
  Filter,
  Grid2X2,
  LayoutList,
  MapPin,
  Plane,
  Search,
  ShieldCheck,
  Target,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
export type DemoEvent = {
  view: string;
  title: string;
  status: string;
  time: string;
};
type ActionKind = 'action' | 'capability' | 'record';
type ActionHandler = (title: string, kind: ActionKind, view?: string) => void;
type Person = {
  initials: string;
  name: string;
  title: string;
  team: string;
  location: string;
  status: string;
  email: string;
  manager: string;
  joined: string;
  type: string;
  skills: string[];
};
const people: Person[] = [
  {
    initials: 'MB',
    name: 'Maya Bennett',
    title: 'Director of People',
    team: 'People',
    location: 'Singapore',
    status: 'Active',
    email: 'maya.bennett@nexus.example',
    manager: 'Elena Brooks',
    joined: '12 Mar 2021',
    type: 'Full-time',
    skills: ['People strategy', 'Talent planning', 'Employee relations'],
  },
  {
    initials: 'AP',
    name: 'Aaron Patel',
    title: 'Head of Engineering',
    team: 'Engineering',
    location: 'Bengaluru',
    status: 'Active',
    email: 'aaron.patel@nexus.example',
    manager: 'Marcus Reed',
    joined: '08 Jul 2020',
    type: 'Full-time',
    skills: ['Platform strategy', 'Leadership', 'Cloud systems'],
  },
  {
    initials: 'OC',
    name: 'Olivia Carter',
    title: 'Product Designer',
    team: 'Product',
    location: 'Singapore',
    status: 'Active',
    email: 'olivia.carter@nexus.example',
    manager: 'Noah Williams',
    joined: '18 Jan 2023',
    type: 'Full-time',
    skills: ['Product design', 'Accessibility', 'Research'],
  },
  {
    initials: 'JL',
    name: 'Jonas Lee',
    title: 'Customer Success Lead',
    team: 'Customer Success',
    location: 'Toronto',
    status: 'Offboarding',
    email: 'jonas.lee@nexus.example',
    manager: 'Eva Garcia',
    joined: '22 Nov 2019',
    type: 'Full-time',
    skills: ['Customer strategy', 'Coaching', 'Renewals'],
  },
  {
    initials: 'NK',
    name: 'Nina Kapoor',
    title: 'Data Analyst',
    team: 'Operations',
    location: 'Mumbai',
    status: 'Active',
    email: 'nina.kapoor@nexus.example',
    manager: 'Aaron Patel',
    joined: '14 Feb 2024',
    type: 'Full-time',
    skills: ['Analytics', 'SQL', 'Workforce planning'],
  },
  {
    initials: 'OT',
    name: 'Owen Taylor',
    title: 'People Operations Partner',
    team: 'People',
    location: 'London',
    status: 'Away',
    email: 'owen.taylor@nexus.example',
    manager: 'Maya Bennett',
    joined: '03 Oct 2022',
    type: 'Full-time',
    skills: ['HR operations', 'Policy', 'Case management'],
  },
];
function useDeviceState<T>(key: string, initial: T) {
  const [value, setValue] = useState(initial);
  useEffect(() => {
    function load() {
      try {
        const stored = window.localStorage.getItem(key);
        if (stored) setValue(JSON.parse(stored));
      } catch {}
    }
    const timer = window.setTimeout(load, 0);
    function sync(event: Event) {
      if ((event as CustomEvent).detail?.key === key) load();
    }
    window.addEventListener('citisphere-demo-change', sync);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('citisphere-demo-change', sync);
    };
  }, [key]);
  function update(next: T | ((current: T) => T)) {
    setValue((current) => {
      const resolved = typeof next === 'function' ? (next as (current: T) => T)(current) : next;
      try {
        window.localStorage.setItem(key, JSON.stringify(resolved));
        window.dispatchEvent(new CustomEvent('citisphere-demo-change', { detail: { key } }));
      } catch {}
      return resolved;
    });
  }
  return [value, update] as const;
}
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
    <div className="connected-heading">
      <div>
        <p className="panel-kicker">{eyebrow}</p>
        <h2>{title}</h2>
        <p>{copy}</p>
      </div>
      {action}
    </div>
  );
}
function EmptyState({ title, copy }: { title: string; copy: string }) {
  return (
    <div className="connected-empty">
      <Search size={24} />
      <b>{title}</b>
      <span>{copy}</span>
    </div>
  );
}
function EmployeeProfile({ person, onClose, act }: { person: Person; onClose: () => void; act: ActionHandler }) {
  const [tab, setTab] = useState('Overview');
  const tabs = [
    'Overview',
    'Job & organization',
    'Attendance & leave',
    'Pay',
    'Performance',
    'Learning',
    'Documents',
    'Activity',
  ];
  return (
    <div
      className="profile-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="employee-profile" role="dialog" aria-modal="true" aria-labelledby="employee-name">
        <header>
          <div className="profile-avatar">{person.initials}</div>
          <div>
            <p className="panel-kicker">Employee record · {person.status}</p>
            <h2 id="employee-name">{person.name}</h2>
            <span>
              {person.title} · {person.team}
            </span>
          </div>
          <button aria-label="Close employee profile" onClick={onClose}>
            <X size={20} />
          </button>
        </header>
        <nav aria-label="Employee profile sections">
          {tabs.map((item) => (
            <button key={item} className={tab === item ? 'active' : ''} onClick={() => setTab(item)}>
              {item}
            </button>
          ))}
        </nav>
        <div className="profile-content">
          {tab === 'Overview' && (
            <>
              <div className="profile-stat-grid">
                {[
                  ['Profile', '96%', 'Complete'],
                  ['Leave', '14 days', 'Available'],
                  ['Goals', '72%', 'On track'],
                  ['Learning', '18h', 'This quarter'],
                ].map(([label, value, note]) => (
                  <article key={label}>
                    <small>{label}</small>
                    <b>{value}</b>
                    <em>{note}</em>
                  </article>
                ))}
              </div>
              <section className="profile-section">
                <div>
                  <p className="panel-kicker">Contact and employment</p>
                  <h3>Core information</h3>
                </div>
                <dl>
                  <div>
                    <dt>Email</dt>
                    <dd>{person.email}</dd>
                  </div>
                  <div>
                    <dt>Location</dt>
                    <dd>{person.location}</dd>
                  </div>
                  <div>
                    <dt>Manager</dt>
                    <dd>{person.manager}</dd>
                  </div>
                  <div>
                    <dt>Joined</dt>
                    <dd>{person.joined}</dd>
                  </div>
                  <div>
                    <dt>Employment</dt>
                    <dd>{person.type}</dd>
                  </div>
                  <div>
                    <dt>Employee ID</dt>
                    <dd>CT-{person.initials}-2842</dd>
                  </div>
                </dl>
              </section>
              <section className="profile-section">
                <div>
                  <p className="panel-kicker">Verified capabilities</p>
                  <h3>Skills</h3>
                </div>
                <div className="skill-cloud">
                  {person.skills.map((skill) => (
                    <span key={skill}>
                      {skill}
                      <Check size={13} />
                    </span>
                  ))}
                </div>
              </section>
            </>
          )}
          {tab === 'Job & organization' && (
            <ProfileTimeline
              title="Position history"
              items={[`${person.title} · ${person.team}`, 'Previous role · Internal mobility', 'Joined CitiSphere']}
            />
          )}
          {tab === 'Attendance & leave' && (
            <ProfileMetrics
              title="Attendance and time away"
              items={[
                ['Attendance', '96.4%'],
                ['Annual leave', '14 days'],
                ['Sick leave', '8 days'],
                ['Pending', '1 request'],
              ]}
            />
          )}
          {tab === 'Pay' && (
            <ProfileMetrics
              title="Compensation access"
              items={[
                ['Pay band', 'P4'],
                ['Last review', 'Apr 2026'],
                ['Benefits', '6 active'],
                ['Payslips', '12 available'],
              ]}
            />
          )}
          {tab === 'Performance' && (
            <ProfileMetrics
              title="Goals and performance"
              items={[
                ['Goal progress', '72%'],
                ['Review readiness', '4 of 5'],
                ['Feedback', '8 responses'],
                ['Next check-in', 'Sep 02'],
              ]}
            />
          )}
          {tab === 'Learning' && (
            <ProfileTimeline
              title="Learning plan"
              items={[
                'Accessible product design · 74%',
                'Data privacy essentials · Complete',
                'Leadership foundations · Recommended',
              ]}
            />
          )}
          {tab === 'Documents' && (
            <ProfileTimeline
              title="Secure documents"
              items={[
                'Employment agreement · Signed',
                'Benefits update · Signature due',
                'Remote work policy · Acknowledged',
              ]}
            />
          )}
          {tab === 'Activity' && (
            <ProfileTimeline
              title="Recent activity"
              items={[
                'Profile reviewed by HR · Today',
                'Leave request submitted · Yesterday',
                'Goal progress updated · Aug 22',
              ]}
            />
          )}
        </div>
        <footer>
          <button className="ghost-action" onClick={() => act(`Message ${person.name}`, 'action', 'People')}>
            Send message
          </button>
          <button className="button small" onClick={() => act(`Update ${person.name}`, 'action', 'People')}>
            Update employee <ArrowRight size={15} />
          </button>
        </footer>
      </section>
    </div>
  );
}
function ProfileMetrics({ title, items }: { title: string; items: string[][] }) {
  return (
    <section className="profile-section profile-module">
      <div>
        <p className="panel-kicker">Connected record</p>
        <h3>{title}</h3>
      </div>
      <div className="profile-stat-grid">
        {items.map(([label, value]) => (
          <article key={label}>
            <small>{label}</small>
            <b>{value}</b>
            <em>View details</em>
          </article>
        ))}
      </div>
    </section>
  );
}
function ProfileTimeline({ title, items }: { title: string; items: string[] }) {
  return (
    <section className="profile-section profile-module">
      <div>
        <p className="panel-kicker">Connected record</p>
        <h3>{title}</h3>
      </div>
      <ol className="profile-timeline">
        {items.map((item, index) => (
          <li key={item}>
            <span>
              <CheckCircle2 size={15} />
            </span>
            <div>
              <b>{item.split(' · ')[0]}</b>
              <small>{item.split(' · ')[1] || ['Current', '2024', '2021'][index]}</small>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
function PeopleWorkspace({ act }: { act: ActionHandler }) {
  const pageSize = 4;
  const [query, setQuery] = useState('');
  const [department, setDepartment] = useState('All departments');
  const [status, setStatus] = useState('All statuses');
  const [sort, setSort] = useState<'name' | 'team'>('name');
  const [mode, setMode] = useState<'table' | 'cards'>('table');
  const [selected, setSelected] = useState<Person | null>(null);
  const [page, setPage] = useState(1);
  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return people
      .filter(
        (person) =>
          (department === 'All departments' || person.team === department) &&
          (status === 'All statuses' || person.status === status) &&
          (!normalized || Object.values(person).flat().join(' ').toLowerCase().includes(normalized)),
      )
      .sort((a, b) => (sort === 'name' ? a.name.localeCompare(b.name) : a.team.localeCompare(b.team)));
  }, [query, department, status, sort]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  return (
    <section className="page-surface connected-page">
      <PageHeading
        eyebrow="Operational HRM"
        title="People"
        copy="The trusted employee system of record for every person, position and reporting relationship."
        action={
          <button className="button small" onClick={() => act('Add employee', 'action', 'People')}>
            <UserPlus size={16} /> Add employee
          </button>
        }
      />
      <div className="people-summary">
        {[
          ['Employees', '1,248', '+4.2%'],
          ['Profile completeness', '97.8%', 'Healthy'],
          ['Documents expiring', '18', 'This month'],
          ['Changes pending', '6', 'Need review'],
        ].map(([label, value, note], index) => (
          <article key={label}>
            <span className={['blue', 'green', 'orange', 'blue'][index]}>
              <Users size={18} />
            </span>
            <small>{label}</small>
            <b>{value}</b>
            <em>{note}</em>
          </article>
        ))}
      </div>
      <div className="people-controls">
        <label className="people-search">
          <Search size={17} />
          <input
            aria-label="Search people"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
            }}
            placeholder="Search name, role, skill or location"
          />
        </label>
        <label>
          <Filter size={15} />
          <select
            aria-label="Department"
            value={department}
            onChange={(event) => {
              setDepartment(event.target.value);
              setPage(1);
            }}
          >
            {['All departments', 'People', 'Engineering', 'Product', 'Customer Success', 'Operations'].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label>
          <select
            aria-label="Status"
            value={status}
            onChange={(event) => {
              setStatus(event.target.value);
              setPage(1);
            }}
          >
            {['All statuses', 'Active', 'Away', 'Offboarding'].map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <label>
          <select
            aria-label="Sort people"
            value={sort}
            onChange={(event) => setSort(event.target.value as 'name' | 'team')}
          >
            <option value="name">Sort: Name</option>
            <option value="team">Sort: Department</option>
          </select>
        </label>
        <div className="view-switch" aria-label="View style">
          <button aria-label="Table view" className={mode === 'table' ? 'active' : ''} onClick={() => setMode('table')}>
            <LayoutList size={17} />
          </button>
          <button aria-label="Card view" className={mode === 'cards' ? 'active' : ''} onClick={() => setMode('cards')}>
            <Grid2X2 size={17} />
          </button>
        </div>
        <button className="export-button" onClick={() => act(`Export ${filtered.length} people`, 'action', 'People')}>
          <Download size={15} /> Export
        </button>
      </div>
      {filtered.length === 0 ? (
        <EmptyState title="No people found" copy="Try another name, skill, department or status." />
      ) : mode === 'table' ? (
        <div className="connected-table">
          <table>
            <thead>
              <tr>
                <th>Employee</th>
                <th>Role</th>
                <th>Department</th>
                <th>Location</th>
                <th>Manager</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((person) => (
                <tr
                  key={person.name}
                  tabIndex={0}
                  onClick={() => setSelected(person)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      setSelected(person);
                    }
                  }}
                >
                  <td>
                    <span>{person.initials}</span>
                    <div>
                      <b>{person.name}</b>
                      <small>{person.email}</small>
                    </div>
                  </td>
                  <td>{person.title}</td>
                  <td>{person.team}</td>
                  <td>
                    <MapPin size={13} />
                    {person.location}
                  </td>
                  <td>{person.manager}</td>
                  <td>
                    <em className={person.status === 'Active' ? 'healthy' : 'attention'}>{person.status}</em>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="people-card-grid">
          {visible.map((person) => (
            <button key={person.name} onClick={() => setSelected(person)}>
              <span>{person.initials}</span>
              <div>
                <b>{person.name}</b>
                <small>{person.title}</small>
                <em>
                  {person.team} · {person.location}
                </em>
              </div>
              <ChevronRight size={17} />
            </button>
          ))}
        </div>
      )}
      <footer className="table-footer">
        <span>
          Showing {filtered.length === 0 ? 0 : (currentPage - 1) * pageSize + 1}–
          {Math.min(currentPage * pageSize, filtered.length)} of {filtered.length} matching employees
        </span>
        <div>
          <button
            aria-label="Previous page"
            disabled={currentPage === 1}
            onClick={() => setPage((value) => Math.max(1, value - 1))}
          >
            <ChevronLeft size={16} />
          </button>
          <b>
            {currentPage} / {totalPages}
          </b>
          <button
            aria-label="Next page"
            disabled={currentPage >= totalPages}
            onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </footer>
      {selected && <EmployeeProfile person={selected} onClose={() => setSelected(null)} act={act} />}
    </section>
  );
}
type Candidate = {
  id: number;
  name: string;
  role: string;
  stage: string;
  score: string;
};
const initialCandidates: Candidate[] = [
  { id: 1, name: 'Nina Thomas', role: 'Product Designer', stage: 'Applied', score: 'New' },
  { id: 2, name: 'Omar Ali', role: 'Backend Engineer', stage: 'Applied', score: 'New' },
  { id: 3, name: 'Rohan Patel', role: 'Backend Engineer', stage: 'Screening', score: '82%' },
  { id: 4, name: 'Emma Taylor', role: 'Finance Partner', stage: 'Screening', score: '78%' },
  { id: 5, name: 'Eva Garcia', role: 'Product Lead', stage: 'Interview', score: '4.6/5' },
  { id: 6, name: 'Noah Williams', role: 'Sales Lead', stage: 'Interview', score: '4.2/5' },
  { id: 7, name: 'Priya Shah', role: 'People Partner', stage: 'Offer', score: 'Approved' },
  { id: 8, name: 'Lucas Martin', role: 'Platform Engineer', stage: 'Hired', score: 'Accepted' },
];
const stages = ['Applied', 'Screening', 'Interview', 'Offer', 'Hired'];
function RecruitmentWorkspace({ act }: { act: ActionHandler }) {
  const [candidates, setCandidates] = useDeviceState<Candidate[]>('citisphere-connected-candidates', initialCandidates);
  const [selected, setSelected] = useState<Candidate | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState('All roles');
  const [stageFilter, setStageFilter] = useState('All stages');
  const roles = useMemo(() => ['All roles', ...Array.from(new Set(candidates.map((item) => item.role)))], [candidates]);
  const visible = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return candidates.filter(
      (item) =>
        (roleFilter === 'All roles' || item.role === roleFilter) &&
        (stageFilter === 'All stages' || item.stage === stageFilter) &&
        (!normalized || `${item.name} ${item.role}`.toLowerCase().includes(normalized)),
    );
  }, [candidates, query, roleFilter, stageFilter]);
  function move(id: number, stage: string) {
    const candidate = candidates.find((item) => item.id === id);
    setCandidates((current) => current.map((item) => (item.id === id ? { ...item, stage } : item)));
    setSelected((current) => (current?.id === id ? { ...current, stage } : current));
    setNotice(`${candidate?.name} moved to ${stage}`);
    window.setTimeout(() => setNotice(''), 1800);
    if (stage === 'Hired' && candidate) {
      try {
        const stored = window.localStorage.getItem('citisphere-connected-onboarding');
        const existing = stored ? JSON.parse(stored) : initialOnboarding;
        if (!existing.some((item: { name: string }) => item.name === candidate.name)) {
          window.localStorage.setItem(
            'citisphere-connected-onboarding',
            JSON.stringify([
              { name: candidate.name, title: candidate.role, start: 'Sep 16', done: 1, blocker: 'Create accounts' },
              ...existing,
            ]),
          );
          window.dispatchEvent(
            new CustomEvent('citisphere-demo-change', { detail: { key: 'citisphere-connected-onboarding' } }),
          );
        }
      } catch {}
    }
  }
  return (
    <section className="page-surface connected-page">
      {notice && (
        <div className="inline-success">
          <CheckCircle2 size={17} />
          {notice}
        </div>
      )}
      <PageHeading
        eyebrow="Talent acquisition"
        title="Recruitment"
        copy="Move approved roles from requisition to accepted offer with one visible, interactive hiring pipeline."
        action={
          <button className="button small" onClick={() => act('Create requisition', 'action', 'Recruitment')}>
            <BriefcaseBusiness size={16} /> Create requisition
          </button>
        }
      />
      <div className="recruit-summary">
        {[
          ['Open roles', '38', '8 urgent'],
          ['Active candidates', String(candidates.filter((item) => item.stage !== 'Hired').length), 'Across 4 stages'],
          ['Interviews', String(candidates.filter((item) => item.stage === 'Interview').length), 'Current pipeline'],
          ['Hired', String(candidates.filter((item) => item.stage === 'Hired').length), 'Creates onboarding'],
        ].map(([label, value, note]) => (
          <article key={label}>
            <small>{label}</small>
            <b>{value}</b>
            <em>{note}</em>
          </article>
        ))}
      </div>
      <div className="pipeline-controls">
        <label>
          <Search size={16} />
          <input
            aria-label="Search recruitment pipeline"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search candidate or role"
          />
        </label>
        <label>
          <Filter size={15} />
          <select
            aria-label="Filter by role"
            value={roleFilter}
            onChange={(event) => setRoleFilter(event.target.value)}
          >
            {roles.map((role) => (
              <option key={role}>{role}</option>
            ))}
          </select>
        </label>
        <label>
          <CalendarDays size={15} />
          <select
            aria-label="Filter by pipeline stage"
            value={stageFilter}
            onChange={(event) => setStageFilter(event.target.value)}
          >
            <option>All stages</option>
            {stages.map((stage) => (
              <option key={stage}>{stage}</option>
            ))}
          </select>
        </label>
      </div>
      {visible.length === 0 ? (
        <EmptyState title="No candidates found" copy="Try another candidate, role or pipeline stage." />
      ) : (
        <div className="connected-pipeline">
          {stages
            .filter((stage) => stageFilter === 'All stages' || stage === stageFilter)
            .map((stage) => (
              <section
                key={stage}
                onDragOver={(event) => event.preventDefault()}
                onDrop={() => {
                  if (dragging !== null) move(dragging, stage);
                  setDragging(null);
                }}
              >
                <header>
                  <b>{stage}</b>
                  <span>{visible.filter((item) => item.stage === stage).length}</span>
                </header>
                <div>
                  {visible
                    .filter((item) => item.stage === stage)
                    .map((candidate) => (
                      <button
                        draggable
                        key={candidate.id}
                        onDragStart={() => setDragging(candidate.id)}
                        onDragEnd={() => setDragging(null)}
                        onClick={() => setSelected(candidate)}
                      >
                        <span>
                          {candidate.name
                            .split(' ')
                            .map((word) => word[0])
                            .join('')}
                        </span>
                        <div>
                          <b>{candidate.name}</b>
                          <small>{candidate.role}</small>
                          <em>{candidate.score}</em>
                        </div>
                        <ChevronRight size={15} />
                      </button>
                    ))}
                </div>
              </section>
            ))}
        </div>
      )}
      {selected && (
        <aside className="candidate-panel" role="dialog" aria-modal="true" aria-labelledby="candidate-title">
          <header>
            <div>
              <p className="panel-kicker">Candidate profile</p>
              <h3 id="candidate-title">{selected.name}</h3>
              <span>{selected.role}</span>
            </div>
            <button aria-label="Close candidate" onClick={() => setSelected(null)}>
              <X size={18} />
            </button>
          </header>
          <div className="candidate-score">
            <span>
              <b>{selected.score}</b>
              <small>Current score</small>
            </span>
            <span>
              <b>{selected.stage}</b>
              <small>Pipeline stage</small>
            </span>
          </div>
          <label>
            Move to stage
            <select value={selected.stage} onChange={(event) => move(selected.id, event.target.value)}>
              {stages.map((stage) => (
                <option key={stage}>{stage}</option>
              ))}
            </select>
          </label>
          <button
            className="ghost-action"
            onClick={() => act(`Schedule ${selected.name} interview`, 'action', 'Recruitment')}
          >
            Schedule interview
          </button>
          <button className="button small" onClick={() => act(`${selected.name} scorecard`, 'record', 'Recruitment')}>
            Open scorecard
          </button>
        </aside>
      )}
    </section>
  );
}
type OnboardRecord = {
  name: string;
  title: string;
  start: string;
  done: number;
  blocker: string;
};
const initialOnboarding: OnboardRecord[] = [
  { name: 'Leah Wilson', title: 'Product Designer', start: 'Aug 28', done: 6, blocker: 'Identity document' },
  { name: 'Rohan Patel', title: 'Backend Engineer', start: 'Sep 02', done: 4, blocker: 'Laptop request' },
  { name: 'Emma Taylor', title: 'Finance Partner', start: 'Sep 04', done: 7, blocker: 'None' },
  { name: 'Lucas Martin', title: 'Platform Engineer', start: 'Sep 09', done: 3, blocker: 'System access' },
];
function OnboardingWorkspace({ act }: { act: ActionHandler }) {
  const [records, setRecords] = useDeviceState<OnboardRecord[]>('citisphere-connected-onboarding', initialOnboarding);
  const [selected, setSelected] = useState<OnboardRecord | null>(null);
  function complete(name: string) {
    setRecords((current) =>
      current.map((item) =>
        item.name === name
          ? { ...item, done: Math.min(8, item.done + 1), blocker: item.done >= 6 ? 'None' : item.blocker }
          : item,
      ),
    );
    setSelected((current) => (current?.name === name ? { ...current, done: Math.min(8, current.done + 1) } : current));
  }
  return (
    <section className="page-surface connected-page">
      <PageHeading
        eyebrow="New hire experience"
        title="Onboarding"
        copy="Coordinate documents, equipment, access, people and first-week milestones before every start date."
        action={
          <button className="button small" onClick={() => act('Start onboarding', 'action', 'Onboarding')}>
            <UserPlus size={16} /> Start onboarding
          </button>
        }
      />
      <div className="onboard-summary">
        {[
          ['Joining', '46', '12 this week'],
          ['Tasks complete', '87%', '+6 pts'],
          ['At risk', String(records.filter((item) => item.blocker !== 'None').length), 'Need attention'],
          ['Ready', '34', 'On track'],
        ].map(([label, value, note]) => (
          <article key={label}>
            <small>{label}</small>
            <b>{value}</b>
            <em>{note}</em>
          </article>
        ))}
      </div>
      <div className="connected-onboarding">
        {records.map((record) => {
          const progress = Math.round((record.done / 8) * 100);
          return (
            <article key={record.name}>
              <header>
                <span>
                  {record.name
                    .split(' ')
                    .map((word) => word[0])
                    .join('')}
                </span>
                <div>
                  <b>{record.name}</b>
                  <small>
                    {record.title} · Starts {record.start}
                  </small>
                </div>
                <em className={record.blocker === 'None' ? 'healthy' : 'attention'}>
                  {record.blocker === 'None' ? 'On track' : 'Blocked'}
                </em>
              </header>
              <div className="onboard-progress">
                <div>
                  <i style={{ width: `${progress}%` }} />
                </div>
                <b>{progress}%</b>
              </div>
              <ul>
                <li className={record.done >= 2 ? 'done' : ''}>
                  <Check size={14} /> Documents verified
                </li>
                <li className={record.done >= 4 ? 'done' : ''}>
                  <Check size={14} /> Equipment assigned
                </li>
                <li className={record.done >= 6 ? 'done' : ''}>
                  <Check size={14} /> Accounts provisioned
                </li>
                <li className={record.done >= 8 ? 'done' : ''}>
                  <Check size={14} /> Manager plan ready
                </li>
              </ul>
              {record.blocker !== 'None' && (
                <p>
                  <Clock3 size={14} /> Blocker: {record.blocker}
                </p>
              )}
              <footer>
                <button onClick={() => setSelected(record)}>View checklist</button>
                <button disabled={record.done === 8} onClick={() => complete(record.name)}>
                  {record.done === 8 ? 'Ready to start' : 'Complete next task'}
                </button>
              </footer>
            </article>
          );
        })}
      </div>
      {selected && (
        <div className="mini-detail">
          <div>
            <p className="panel-kicker">Onboarding checklist</p>
            <h3>{selected.name}</h3>
            <p>{selected.done} of 8 tasks complete. Next task is assigned to the relevant owner.</p>
          </div>
          <button aria-label="Close" onClick={() => setSelected(null)}>
            <X size={18} />
          </button>
          <button className="button small" disabled={selected.done === 8} onClick={() => complete(selected.name)}>
            Complete next task
          </button>
          <button
            className="ghost-action"
            onClick={() => act(`${selected.name} equipment request`, 'action', 'Onboarding')}
          >
            Open equipment request
          </button>
        </div>
      )}
    </section>
  );
}
type LeaveRequest = {
  id: number;
  initials: string;
  name: string;
  type: string;
  dates: string;
  balance: string;
  status: string;
};
const initialLeave: LeaveRequest[] = [
  {
    id: 1,
    initials: 'SO',
    name: 'Sofia Ortiz',
    type: 'Annual leave',
    dates: 'Aug 29–30',
    balance: '14 days available',
    status: 'Pending',
  },
  {
    id: 2,
    initials: 'NK',
    name: 'Nina Kapoor',
    type: 'Remote work',
    dates: 'Aug 28',
    balance: 'Policy eligible',
    status: 'Pending',
  },
  {
    id: 3,
    initials: 'OT',
    name: 'Owen Taylor',
    type: 'Sick leave',
    dates: 'Aug 26–27',
    balance: '8 days available',
    status: 'Pending',
  },
];
function LeaveWorkspace() {
  const [requests, setRequests] = useDeviceState<LeaveRequest[]>('citisphere-connected-leave', initialLeave);
  const [selected, setSelected] = useState<LeaveRequest | null>(null);
  const pending = requests.filter((item) => item.status === 'Pending').length;
  function decide(id: number, status: string) {
    setRequests((current) => current.map((item) => (item.id === id ? { ...item, status } : item)));
    setSelected(null);
  }
  return (
    <section className="page-surface connected-page">
      <PageHeading
        eyebrow="Time and attendance"
        title="Attendance & Leave"
        copy="Review requests with balances, policy eligibility and team-calendar context before recording a decision."
      />
      <div className="leave-summary">
        {[
          ['Present today', '1,176', '94.2%'],
          ['Pending requests', String(pending), 'Needs review'],
          ['Working remotely', '42', '3.4%'],
          ['Attendance alerts', '6', 'Review'],
        ].map(([label, value, note]) => (
          <article key={label}>
            <small>{label}</small>
            <b>{value}</b>
            <em>{note}</em>
          </article>
        ))}
      </div>
      <div className="connected-leave">
        <section>
          <div className="subheading">
            <div>
              <p className="panel-kicker">Approval inbox</p>
              <h3>Leave and flexible work</h3>
            </div>
            <span>{pending} pending</span>
          </div>
          {requests.map((request) => (
            <article key={request.id}>
              <span>{request.initials}</span>
              <div>
                <b>{request.name}</b>
                <small>
                  {request.type} · {request.dates}
                </small>
                <em>{request.balance}</em>
              </div>
              <strong
                className={request.status === 'Approved' ? 'healthy' : request.status === 'Declined' ? 'attention' : ''}
              >
                {request.status}
              </strong>
              <button onClick={() => setSelected(request)}>
                {request.status === 'Pending' ? 'Review' : 'Details'}
              </button>
            </article>
          ))}
        </section>
        <aside>
          <p className="panel-kicker">Team availability</p>
          <h3>Calendar impact</h3>
          <div className="calendar-strip">
            {['Mon 24', 'Tue 25', 'Wed 26', 'Thu 27', 'Fri 28', 'Sat 29', 'Sun 30'].map((day, index) => (
              <span key={day} className={index > 3 ? 'busy' : ''}>
                <b>{day.split(' ')[1]}</b>
                <small>{day.split(' ')[0]}</small>
                <i>{index > 3 ? '3 away' : '1 away'}</i>
              </span>
            ))}
          </div>
          <div className="attendance-health">
            <b>94.2%</b>
            <span>Attendance remains within the healthy range.</span>
          </div>
        </aside>
      </div>
      {selected && (
        <div className="decision-modal">
          <header>
            <div>
              <p className="panel-kicker">Leave decision</p>
              <h3>{selected.name}</h3>
              <span>
                {selected.type} · {selected.dates}
              </span>
            </div>
            <button aria-label="Close" onClick={() => setSelected(null)}>
              <X size={18} />
            </button>
          </header>
          <dl>
            <div>
              <dt>Available balance</dt>
              <dd>{selected.balance}</dd>
            </div>
            <div>
              <dt>Policy check</dt>
              <dd>
                <ShieldCheck size={14} /> Eligible
              </dd>
            </div>
            <div>
              <dt>Team coverage</dt>
              <dd>Healthy · 83%</dd>
            </div>
          </dl>
          {selected.status === 'Pending' ? (
            <footer>
              <button onClick={() => decide(selected.id, 'Declined')}>Decline</button>
              <button onClick={() => decide(selected.id, 'Changes requested')}>Request changes</button>
              <button className="button small" onClick={() => decide(selected.id, 'Approved')}>
                Approve request
              </button>
            </footer>
          ) : (
            <div className="recorded-decision">
              <CheckCircle2 size={18} /> Decision recorded: {selected.status}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
type PayrollCheck = {
  id: number;
  title: string;
  owner: string;
  done: boolean;
  blocked?: boolean;
};
const initialPayroll: PayrollCheck[] = [
  { id: 1, title: 'Employee changes validated', owner: 'People Operations', done: true },
  { id: 2, title: 'Attendance inputs reconciled', owner: 'Payroll Team', done: true },
  { id: 3, title: 'Variable pay approved', owner: 'Business leaders', done: false },
  { id: 4, title: 'Finance sign-off', owner: 'David Kim', done: false },
  { id: 5, title: 'Payslip generation', owner: 'Payroll Team', done: false, blocked: true },
];
function PayrollWorkspace({ act }: { act: ActionHandler }) {
  const [checks, setChecks] = useDeviceState<PayrollCheck[]>('citisphere-connected-payroll', initialPayroll);
  const complete = checks.filter((item) => item.done).length;
  const readiness = 92 + complete * 2;
  const [tab, setTab] = useState('Run overview');
  function toggle(id: number) {
    setChecks((current) =>
      current.map((item) => (item.id === id ? { ...item, done: !item.done, blocked: false } : item)),
    );
  }
  return (
    <section className="page-surface connected-page">
      <PageHeading
        eyebrow="Pay and rewards"
        title="Payroll & Compensation"
        copy="Validate every payroll input, resolve exceptions and route an auditable pay run to Finance."
        action={
          <button
            className="button small"
            onClick={() => act('Start compensation cycle', 'action', 'Payroll & Compensation')}
          >
            <CircleDollarSign size={16} /> Compensation cycle
          </button>
        }
      />
      <nav className="module-tabs">
        {['Run overview', 'Exceptions', 'Variable pay', 'Pay equity'].map((item) => (
          <button key={item} className={tab === item ? 'active' : ''} onClick={() => setTab(item)}>
            {item}
          </button>
        ))}
      </nav>
      {tab === 'Run overview' ? (
        <div className="connected-payroll">
          <section>
            <div className="payroll-hero">
              <div className="readiness-ring" style={{ '--ready': `${readiness * 3.6}deg` } as React.CSSProperties}>
                <span>
                  <b>{readiness}%</b>
                  <small>ready</small>
                </span>
              </div>
              <div>
                <p className="panel-kicker">August payroll</p>
                <h3>₹1.53Cr</h3>
                <span>1,248 employees · closes tomorrow</span>
              </div>
            </div>
            <div className="payroll-checks">
              {checks.map((check, index) => (
                <button key={check.id} disabled={check.blocked} onClick={() => toggle(check.id)}>
                  <span className={check.done ? 'complete' : check.blocked ? 'blocked' : ''}>
                    {check.done ? <Check size={16} /> : index + 1}
                  </span>
                  <div>
                    <b>{check.title}</b>
                    <small>Owner: {check.owner}</small>
                  </div>
                  <em>{check.done ? 'Complete' : check.blocked ? 'Waiting' : 'Ready for review'}</em>
                  <ChevronRight size={16} />
                </button>
              ))}
            </div>
          </section>
          <aside>
            <p className="panel-kicker">Control summary</p>
            <h3>Pay-run health</h3>
            {[
              ['Gross payroll', '₹1.89Cr'],
              ['Deductions', '₹36L'],
              ['Net payroll', '₹1.53Cr'],
              ['Exceptions', '24'],
              ['Variance', '+1.8%'],
            ].map(([label, value]) => (
              <div key={label}>
                <span>{label}</span>
                <b>{value}</b>
              </div>
            ))}
            <button
              className="ghost-action"
              onClick={() => act('Payroll reconciliation report', 'record', 'Payroll & Compensation')}
            >
              <FileText size={15} /> Reconciliation report
            </button>
          </aside>
        </div>
      ) : tab === 'Exceptions' ? (
        <ExceptionList />
      ) : tab === 'Variable pay' ? (
        <ProfileMetrics
          title="Variable pay approval"
          items={[
            ['Pending', '18 employees'],
            ['Value', '₹42.6L'],
            ['Departments', '4'],
            ['Due', 'Tomorrow'],
          ]}
        />
      ) : (
        <ProfileMetrics
          title="Pay-equity analysis"
          items={[
            ['Adjusted gap', '2.8%'],
            ['Improvement', '-0.6 pts'],
            ['Groups reviewed', '24'],
            ['Actions', '6 open'],
          ]}
        />
      )}
    </section>
  );
}
function ExceptionList() {
  const initial = [
    ['Olivia Carter', 'Missing variable-pay approval', 'Product', '₹18,400'],
    ['Owen Taylor', 'Attendance mismatch', 'People', '8 hours'],
    ['Nina Kapoor', 'Tax declaration incomplete', 'Operations', 'Document'],
    ['Jonas Lee', 'Final settlement review', 'Customer Success', '₹62,400'],
  ];
  const [items, setItems] = useState(initial);
  const [selected, setSelected] = useState<string[]>([]);
  const [detail, setDetail] = useState<string | null>(null);
  function resolve() {
    setItems((current) => current.filter(([name]) => !selected.includes(name)));
    setSelected([]);
    setDetail(null);
  }
  return (
    <div className="exception-list">
      <div className="subheading">
        <div>
          <p className="panel-kicker">Validation queue</p>
          <h3>{items.length} sample payroll exceptions</h3>
        </div>
        <button disabled={selected.length === 0} onClick={resolve}>
          Resolve selected ({selected.length})
        </button>
      </div>
      {items.length ? (
        items.map(([name, issue, team, value]) => (
          <article key={name} className={detail === name ? 'selected' : ''}>
            <input
              type="checkbox"
              checked={selected.includes(name)}
              onChange={(event) =>
                setSelected((current) =>
                  event.target.checked ? [...current, name] : current.filter((item) => item !== name),
                )
              }
              aria-label={`Select ${name}`}
            />
            <span>
              {name
                .split(' ')
                .map((word) => word[0])
                .join('')}
            </span>
            <div>
              <b>{name}</b>
              <small>{issue}</small>
              {detail === name && <small>Next step: verify the source record, then resolve this exception.</small>}
            </div>
            <em>{team}</em>
            <strong>{value}</strong>
            <button
              aria-label={`View ${name} exception`}
              onClick={() => setDetail((current) => (current === name ? null : name))}
            >
              <ChevronRight size={16} />
            </button>
          </article>
        ))
      ) : (
        <div className="connected-empty">
          <CheckCircle2 size={24} />
          <b>No sample exceptions</b>
          <span>The selected payroll exceptions were resolved.</span>
        </div>
      )}
    </div>
  );
}
function PerformanceWorkspace({ act, activity }: { act: ActionHandler; activity: DemoEvent[] }) {
  return (
    <section className="page-surface connected-page">
      <PageHeading
        eyebrow="Growth and performance"
        title="Performance"
        copy="Run goals, feedback, reviews and calibration as one continuous performance process."
        action={
          <button className="button small" onClick={() => act('Open calibration', 'action', 'Performance')}>
            <Target size={16} /> Calibration
          </button>
        }
      />
      <div className="performance-connected">
        <section>
          <p className="panel-kicker">Quarterly cycle</p>
          <div className="large-cycle">
            <span>
              <b>76%</b>
              <small>complete</small>
            </span>
          </div>
          <div>
            {[
              ['Completed', '9,760', 'green'],
              ['In progress', '2,418', 'blue'],
              ['Overdue', '664', 'orange'],
            ].map(([label, value, tone]) => (
              <span key={label}>
                <i className={tone} />
                <small>{label}</small>
                <b>{value}</b>
              </span>
            ))}
          </div>
        </section>
        <section>
          <div className="subheading">
            <div>
              <p className="panel-kicker">Department readiness</p>
              <h3>Review progress</h3>
            </div>
            <span>24 overdue</span>
          </div>
          {[
            ['Product', 84, 'Healthy'],
            ['Engineering', 72, 'Attention'],
            ['Customer Success', 79, 'Healthy'],
            ['Operations', 68, 'Attention'],
            ['People', 91, 'Healthy'],
          ].map(([team, progress, status]) => (
            <button key={team as string} onClick={() => act(`${team} performance review`, 'record', 'Performance')}>
              <b>{team}</b>
              <div>
                <i style={{ width: `${progress}%` }} />
              </div>
              <strong>{progress}%</strong>
              <em className={status === 'Healthy' ? 'healthy' : 'attention'}>{status}</em>
            </button>
          ))}
        </section>
      </div>
      {activity.filter((item) => item.view === 'Performance').length > 0 && (
        <div className="inline-success">
          <CheckCircle2 size={17} />
          {activity.filter((item) => item.view === 'Performance').length} saved performance changes
        </div>
      )}
    </section>
  );
}
export function ConnectedHRPage({ view, act, activity }: { view: string; act: ActionHandler; activity: DemoEvent[] }) {
  if (view === 'People') return <PeopleWorkspace act={act} />;
  if (view === 'Recruitment') return <RecruitmentWorkspace act={act} />;
  if (view === 'Onboarding') return <OnboardingWorkspace act={act} />;
  if (view === 'Attendance & Leave') return <LeaveWorkspace />;
  if (view === 'Payroll & Compensation') return <PayrollWorkspace act={act} />;
  if (view === 'Performance') return <PerformanceWorkspace act={act} activity={activity} />;
  return null;
}
export function EmployeeHomeProfile({ act }: { act: ActionHandler }) {
  const person = people.find((item) => item.name === 'Olivia Carter')!;
  const [tab, setTab] = useState('Personal');
  return (
    <section className="page-surface connected-page employee-self-profile">
      <PageHeading
        eyebrow="Employee self-service"
        title="My Profile"
        copy="Review personal details, employment information, skills and privacy preferences."
        action={
          <button className="button small" onClick={() => act(`Edit ${person.name} details`, 'action', 'My Profile')}>
            Edit details
          </button>
        }
      />
      <div className="self-profile-hero">
        <span>{person.initials}</span>
        <div>
          <h3>{person.name}</h3>
          <p>
            {person.title} · {person.team}
          </p>
          <em>
            <MapPin size={13} />
            {person.location}
          </em>
        </div>
        <div>
          <b>94%</b>
          <small>Profile complete</small>
        </div>
      </div>
      <nav className="module-tabs">
        {['Personal', 'Employment', 'Skills', 'Privacy'].map((item) => (
          <button key={item} className={tab === item ? 'active' : ''} onClick={() => setTab(item)}>
            {item}
          </button>
        ))}
      </nav>
      {tab === 'Personal' ? (
        <section className="profile-section">
          <div>
            <p className="panel-kicker">Contact details</p>
            <h3>Personal information</h3>
          </div>
          <dl>
            <div>
              <dt>Email</dt>
              <dd>{person.email}</dd>
            </div>
            <div>
              <dt>Location</dt>
              <dd>{person.location}</dd>
            </div>
            <div>
              <dt>Phone</dt>
              <dd>+65 8123 4720</dd>
            </div>
            <div>
              <dt>Emergency contact</dt>
              <dd>Daniel Carter</dd>
            </div>
          </dl>
        </section>
      ) : tab === 'Employment' ? (
        <ProfileMetrics
          title="Employment information"
          items={[
            ['Job title', person.title],
            ['Manager', person.manager],
            ['Joined', person.joined],
            ['Type', person.type],
          ]}
        />
      ) : tab === 'Skills' ? (
        <section className="profile-section">
          <div>
            <p className="panel-kicker">Verified skills</p>
            <h3>Skills and interests</h3>
          </div>
          <div className="skill-cloud">
            {person.skills.map((skill) => (
              <span key={skill}>
                {skill}
                <Check size={13} />
              </span>
            ))}
            <button onClick={() => act('Add skill', 'action', 'My Profile')}>+ Add skill</button>
          </div>
        </section>
      ) : (
        <section className="privacy-card">
          <ShieldCheck size={28} />
          <h3>Your data, clearly controlled</h3>
          <p>
            Only authorized HR partners and your manager can view employment details. Sensitive pay and wellbeing
            information remains restricted.
          </p>
          <button onClick={() => act('Privacy preferences', 'capability', 'My Profile')}>
            Manage privacy preferences
          </button>
        </section>
      )}
    </section>
  );
}
type PersonalLeave = {
  type: string;
  dates: string;
  status: string;
};
export function EmployeeLeaveWorkspace() {
  const [requests, setRequests] = useDeviceState<PersonalLeave[]>('citisphere-sofia-leave', [
    { type: 'Annual leave', dates: 'Aug 29–30', status: 'Pending' },
    { type: 'Sick leave', dates: 'Jul 12', status: 'Approved' },
    { type: 'Remote work', dates: 'Jun 03', status: 'Approved' },
  ]);
  const [formOpen, setFormOpen] = useState(false);
  const [policyOpen, setPolicyOpen] = useState(false);
  const [type, setType] = useState('Annual leave');
  const [start, setStart] = useState('2026-09-10');
  const [end, setEnd] = useState('2026-09-11');
  const [success, setSuccess] = useState('');
  const [selectedDays, setSelectedDays] = useState<number[]>([10, 11]);
  function submit(event: React.FormEvent) {
    event.preventDefault();
    const format = (value: string) =>
      new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' }).format(new Date(`${value}T00:00:00`));
    setRequests((current) => [{ type, dates: `${format(start)}–${format(end)}`, status: 'Pending' }, ...current]);
    setFormOpen(false);
    setSuccess('Leave request sent to Noah Williams');
    window.setTimeout(() => setSuccess(''), 2200);
  }
  function cancel(index: number) {
    if (window.confirm('Cancel this pending leave request?')) {
      setRequests((current) => current.filter((_, itemIndex) => itemIndex !== index));
      setSuccess('Pending request cancelled');
      window.setTimeout(() => setSuccess(''), 2200);
    }
  }
  function chooseDay(day: number) {
    if (day < 1 || day > 30) return;
    setSelectedDays((current) =>
      current.includes(day) ? current.filter((item) => item !== day) : [...current, day].sort((a, b) => a - b),
    );
  }
  return (
    <section className="page-surface connected-page employee-leave">
      {success && (
        <div className="inline-success">
          <CheckCircle2 size={17} />
          {success}
        </div>
      )}
      <PageHeading
        eyebrow="Employee self-service"
        title="Leave"
        copy="Plan time away with clear balances, policy guidance and team-calendar context."
        action={
          <button className="button small" onClick={() => setFormOpen(true)}>
            <CalendarDays size={16} /> Request leave
          </button>
        }
      />
      <div className="personal-balances">
        {[
          ['Annual leave', '14 days', 'Available'],
          ['Sick leave', '8 days', 'Available'],
          ['Personal leave', '3 days', 'Available'],
          ['Pending', String(requests.filter((item) => item.status === 'Pending').length), 'Manager review'],
        ].map(([label, value, note], index) => (
          <article key={label}>
            <span className={['blue', 'green', 'orange', 'blue'][index]}>
              <CalendarDays size={17} />
            </span>
            <small>{label}</small>
            <b>{value}</b>
            <em>{note}</em>
          </article>
        ))}
      </div>
      <div className="personal-leave-layout">
        <section>
          <div className="subheading">
            <div>
              <p className="panel-kicker">My requests</p>
              <h3>Leave history</h3>
            </div>
            <button onClick={() => setPolicyOpen(true)}>View policy</button>
          </div>
          {requests.map((request, index) => (
            <article key={`${request.type}-${request.dates}-${index}`}>
              <span>
                <Plane size={16} />
              </span>
              <div>
                <b>{request.type}</b>
                <small>{request.dates}</small>
              </div>
              <em
                className={request.status === 'Approved' ? 'healthy' : request.status === 'Pending' ? 'attention' : ''}
              >
                {request.status}
              </em>
              {request.status === 'Pending' && <button onClick={() => cancel(index)}>Cancel</button>}
            </article>
          ))}
        </section>
        <aside>
          <p className="panel-kicker">September 2026</p>
          <h3>Team calendar</h3>
          <div className="month-calendar">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day, index) => (
              <b key={`${day}-${index}`}>{day}</b>
            ))}
            {Array.from({ length: 35 }, (_, index) => index - 1).map((day, index) => (
              <button
                key={index}
                aria-label={day > 0 && day <= 30 ? `September ${day}` : undefined}
                aria-pressed={day > 0 && day <= 30 ? selectedDays.includes(day) : undefined}
                onClick={() => chooseDay(day)}
                disabled={day < 1 || day > 30}
                className={selectedDays.includes(day) ? 'selected' : [4, 18, 25].includes(day) ? 'team-away' : ''}
              >
                {day > 0 && day <= 30 ? day : ''}
              </button>
            ))}
          </div>
          <footer>
            <span>
              <i /> Your selected dates
            </span>
            <span>
              <i /> Team member away
            </span>
          </footer>
        </aside>
      </div>
      {formOpen && (
        <div className="leave-form-card" role="dialog" aria-modal="true" aria-labelledby="leave-form-title">
          <header>
            <div>
              <p className="panel-kicker">New request</p>
              <h3 id="leave-form-title">Request time away</h3>
            </div>
            <button aria-label="Close" onClick={() => setFormOpen(false)}>
              <X size={18} />
            </button>
          </header>
          <form onSubmit={submit}>
            <label>
              Leave type
              <select value={type} onChange={(event) => setType(event.target.value)}>
                <option>Annual leave</option>
                <option>Sick leave</option>
                <option>Personal leave</option>
                <option>Remote work</option>
              </select>
            </label>
            <div>
              <label>
                Start date
                <PearlDateInput value={start} onValueChange={setStart} ariaLabel="Choose leave start date" required />
              </label>
              <label>
                End date
                <PearlDateInput
                  value={end}
                  min={start}
                  onValueChange={setEnd}
                  ariaLabel="Choose leave end date"
                  required
                />
              </label>
            </div>
            <div className="policy-check">
              <ShieldCheck size={17} />
              <span>
                <b>Policy check passed</b>
                <small>14 days available · no team coverage conflict</small>
              </span>
            </div>
            <label>
              Note
              <textarea placeholder="Optional note for your manager" />
            </label>
            <button className="button small">Send request</button>
          </form>
        </div>
      )}
      {policyOpen && (
        <div className="leave-form-card policy-dialog" role="dialog" aria-modal="true" aria-labelledby="policy-title">
          <header>
            <div>
              <p className="panel-kicker">Employee policy</p>
              <h3 id="policy-title">Time away, clearly explained</h3>
            </div>
            <button aria-label="Close policy" onClick={() => setPolicyOpen(false)}>
              <X size={18} />
            </button>
          </header>
          <div className="policy-copy">
            <p>
              <b>Annual leave</b> Submit requests before the planned start date. Your manager reviews team coverage
              before approval.
            </p>
            <p>
              <b>Sick leave</b> Can be submitted on the day. Supporting documents may be requested for extended absence.
            </p>
            <p>
              <b>Changes</b> Pending requests can be cancelled here. Approved requests should be changed through HR.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
export function EmployeePayWorkspace({ act }: { act: ActionHandler }) {
  const [selected, setSelected] = useState('August 2026');
  const payslips = [
    ['August 2026', '₹1,84,000', 'Paid Aug 25'],
    ['July 2026', '₹1,84,000', 'Paid Jul 25'],
    ['June 2026', '₹2,02,000', 'Paid Jun 25'],
    ['May 2026', '₹1,84,000', 'Paid May 25'],
  ];
  return (
    <section className="page-surface connected-page employee-pay">
      <PageHeading
        eyebrow="Private pay information"
        title="Pay & Benefits"
        copy="Access payslips, compensation history, tax documents and active benefits securely."
        action={
          <button
            className="button small"
            onClick={() => act(`${selected} payslip download`, 'action', 'Pay & Benefits')}
          >
            <Download size={16} /> Download payslip
          </button>
        }
      />
      <div className="pay-hero">
        <div>
          <p className="panel-kicker">Latest net pay</p>
          <b>₹1,84,000</b>
          <span>Paid on August 25, 2026</span>
        </div>
        <div>
          {[
            ['Gross pay', '₹2,32,000'],
            ['Deductions', '₹48,000'],
            ['Benefits', '₹18,400'],
            ['Year to date', '₹15,68,000'],
          ].map(([label, value]) => (
            <span key={label}>
              <small>{label}</small>
              <b>{value}</b>
            </span>
          ))}
        </div>
      </div>
      <div className="employee-pay-layout">
        <section>
          <div className="subheading">
            <div>
              <p className="panel-kicker">Pay history</p>
              <h3>Payslips</h3>
            </div>
            <span>2026</span>
          </div>
          {payslips.map(([period, value, status]) => (
            <button key={period} className={selected === period ? 'selected' : ''} onClick={() => setSelected(period)}>
              <span>
                <FileText size={17} />
              </span>
              <div>
                <b>{period}</b>
                <small>{status}</small>
              </div>
              <strong>{value}</strong>
              <ChevronRight size={16} />
            </button>
          ))}
        </section>
        <aside>
          <p className="panel-kicker">Payslip preview</p>
          <h3>{selected}</h3>
          <div className="payslip-paper">
            <header>
              <BrandMark />
              <div>
                <b>CitiSphere</b>
                <small>Employee payslip</small>
              </div>
            </header>
            <dl>
              <div>
                <dt>Employee</dt>
                <dd>Olivia Carter</dd>
              </div>
              <div>
                <dt>Employee ID</dt>
                <dd>CS-OC-10482</dd>
              </div>
              <div>
                <dt>Gross earnings</dt>
                <dd>₹2,32,000</dd>
              </div>
              <div>
                <dt>Tax and deductions</dt>
                <dd>-₹48,000</dd>
              </div>
              <div>
                <dt>Net pay</dt>
                <dd>₹1,84,000</dd>
              </div>
            </dl>
            <footer>Private · Generated for demo use</footer>
          </div>
        </aside>
      </div>
      <div className="benefits-strip">
        {[
          ['Health coverage', 'Active', 'Family plan'],
          ['Retirement', '8%', 'Employer matched'],
          ['Wellbeing', '₹50,000', 'Annual allowance'],
        ].map(([title, value, note]) => (
          <article key={title}>
            <span>
              <ShieldCheck size={18} />
            </span>
            <div>
              <small>{title}</small>
              <b>{value}</b>
              <em>{note}</em>
            </div>
            <button onClick={() => act(title, 'record', 'Pay & Benefits')}>Manage</button>
          </article>
        ))}
      </div>
    </section>
  );
}
function BrandMark() {
  return <span className="mini-brand-mark" />;
}

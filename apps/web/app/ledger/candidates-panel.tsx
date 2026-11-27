'use client';

import { useState } from 'react';
import { apiRequest } from '../api';
import { useApi, Section, Resource, DataTable, StatusBadge, shortDate, type Column } from './data-view';
import { ActionMessage, SelectField, TextAreaField, TextField, useAction } from './forms';
import { Button } from './ui';

type Stage = 'APPLIED' | 'SCREENING' | 'INTERVIEW' | 'OFFER' | 'HIRED' | 'REJECTED';
type Application = {
  id: string;
  stage: Stage;
  appliedAt: string;
  employeeId: string | null;
  candidate: { firstName: string; lastName: string; email: string };
  jobOpening: { id: string; title: string };
};
type Job = { id: string; title: string; status: string };

const STAGES: Array<{ value: Stage; label: string }> = [
  { value: 'APPLIED', label: 'Applied' },
  { value: 'SCREENING', label: 'Screening' },
  { value: 'INTERVIEW', label: 'Interview' },
  { value: 'OFFER', label: 'Offer' },
  { value: 'REJECTED', label: 'Rejected' },
];
const name = (application: Application) => `${application.candidate.firstName} ${application.candidate.lastName}`;

/** Move one candidate to another stage, with an optional note. The API decides which moves are allowed. */
function StageControl({ application, onChanged }: { application: Application; onChanged: () => void }) {
  const action = useAction();
  const [stage, setStage] = useState<string>(application.stage === 'HIRED' ? '' : application.stage);
  const [note, setNote] = useState('');
  if (application.stage === 'HIRED') return <span>Hired</span>;

  async function move() {
    const ok = await action.run(
      () =>
        apiRequest(`/recruitment/applications/${application.id}/stage`, {
          method: 'PATCH',
          body: JSON.stringify({ stage, note: note.trim() || undefined }),
        }),
      `${name(application)} moved to ${STAGES.find((entry) => entry.value === stage)?.label ?? stage}.`,
    );
    if (ok) {
      setNote('');
      onChanged();
    }
  }
  return (
    <form
      className="cl-inline-form is-compact"
      onSubmit={(event) => {
        event.preventDefault();
        void move();
      }}
    >
      <label className="cl-sr-only" htmlFor={`stage-${application.id}`}>
        Stage for {name(application)}
      </label>
      <select id={`stage-${application.id}`} value={stage} onChange={(event) => setStage(event.target.value)}>
        {STAGES.map((entry) => (
          <option key={entry.value} value={entry.value}>
            {entry.label}
          </option>
        ))}
      </select>
      <label className="cl-sr-only" htmlFor={`note-${application.id}`}>
        Note for {name(application)} (optional)
      </label>
      <input
        id={`note-${application.id}`}
        type="text"
        placeholder="Note (optional)"
        maxLength={1000}
        autoComplete="off"
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      <Button type="submit" variant="secondary" disabled={action.saving || stage === application.stage}>
        {action.saving ? 'Moving…' : 'Move'}
        <span className="cl-sr-only"> {name(application)}</span>
      </Button>
      <span className="cl-form-status" role="status">
        {action.message}
      </span>
      {action.error ? (
        <span className="cl-form-error" role="alert">
          {action.error}
        </span>
      ) : null}
    </form>
  );
}

/** Turn a candidate at the offer stage into an employee record. Only offered once they are at Offer. */
function ConvertControl({ application, onConverted }: { application: Application; onConverted: () => void }) {
  const action = useAction();
  const [open, setOpen] = useState(false);
  const [employeeNumber, setEmployeeNumber] = useState('');
  const [startDate, setStartDate] = useState('');
  if (application.stage !== 'OFFER' || application.employeeId) return null;

  async function convert() {
    const ok = await action.run(
      () =>
        apiRequest(`/recruitment/applications/${application.id}/convert`, {
          method: 'POST',
          body: JSON.stringify({ employeeNumber: employeeNumber.trim(), startDate }),
        }),
      `${name(application)} is now an employee.`,
    );
    if (ok) {
      setOpen(false);
      onConverted();
    }
  }
  return (
    <div>
      <Button variant="ghost" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
        {open ? 'Close' : 'Create employee'}
        <span className="cl-sr-only"> for {name(application)}</span>
      </Button>
      {open ? (
        <form
          className="cl-form-panel"
          aria-label={`Create employee for ${name(application)}`}
          onSubmit={(event) => {
            event.preventDefault();
            void convert();
          }}
        >
          <div className="cl-form-row">
            <TextField
              label="Employee number"
              value={employeeNumber}
              onChange={setEmployeeNumber}
              maxLength={40}
              required
            />
            <TextField label="Start date" type="date" value={startDate} onChange={setStartDate} required />
          </div>
          <div className="cl-form-actions">
            <Button type="submit" disabled={action.saving || !employeeNumber.trim() || !startDate}>
              {action.saving ? 'Creating…' : 'Create employee record'}
            </Button>
          </div>
          <ActionMessage state={action} />
        </form>
      ) : null}
    </div>
  );
}

/** Add a candidate to one of the open openings. */
function AddCandidateForm({ onAdded }: { onAdded: () => void }) {
  const jobs = useApi<Job[]>('/recruitment/jobs');
  const action = useAction();
  const [jobOpeningId, setJobOpeningId] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [source, setSource] = useState('');
  const [note, setNote] = useState('');

  async function submit() {
    const added = `${firstName.trim()} ${lastName.trim()}`;
    const ok = await action.run(
      () =>
        apiRequest('/recruitment/applications', {
          method: 'POST',
          body: JSON.stringify({
            jobOpeningId,
            firstName: firstName.trim(),
            lastName: lastName.trim(),
            email: email.trim(),
            phone: phone.trim() || undefined,
            source: source.trim(),
            note: note.trim() || undefined,
          }),
        }),
      `${added} was added to the pipeline.`,
    );
    if (ok) {
      setFirstName('');
      setLastName('');
      setEmail('');
      setPhone('');
      setSource('');
      setNote('');
      onAdded();
    }
  }

  const open = (jobs.data ?? []).filter((job) => job.status === 'OPEN');
  const incomplete = !jobOpeningId || !firstName.trim() || !lastName.trim() || !email.trim() || !source.trim();
  return (
    <form
      className="cl-form"
      aria-label="Add a candidate"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <SelectField
        label="Opening"
        hint={open.length === 0 && jobs.data ? 'No opening is open for applications. Open one above first.' : undefined}
        value={jobOpeningId}
        onChange={setJobOpeningId}
        options={open.map((job) => ({ value: job.id, label: job.title }))}
        placeholder="Choose an opening"
        required
      />
      <div className="cl-form-row">
        <TextField label="First name" value={firstName} onChange={setFirstName} required />
        <TextField label="Last name" value={lastName} onChange={setLastName} required />
      </div>
      <div className="cl-form-row">
        <TextField label="Email" value={email} onChange={setEmail} maxLength={254} required />
        <TextField label="Phone (optional)" value={phone} onChange={setPhone} maxLength={40} />
        <TextField
          label="Source"
          hint="For example referral, LinkedIn, careers page."
          value={source}
          onChange={setSource}
          required
        />
      </div>
      <TextAreaField label="Note (optional)" value={note} onChange={setNote} maxLength={1000} />
      <div className="cl-form-actions">
        <Button type="submit" disabled={action.saving || incomplete}>
          {action.saving ? 'Adding…' : 'Add candidate'}
        </Button>
      </div>
      <ActionMessage state={action} />
    </form>
  );
}

/** The candidate pipeline for the organisation: who applied where, the stage each is at, and the next step. */
export function CandidatesPanel() {
  const applications = useApi<Application[]>('/recruitment/applications');
  const [adding, setAdding] = useState(false);

  const columns: Column<Application>[] = [
    {
      header: 'Candidate',
      rowHeader: true,
      cell: (row) => (
        <>
          <strong>{name(row)}</strong>
          <small>{row.candidate.email}</small>
        </>
      ),
    },
    { header: 'Opening', cell: (row) => row.jobOpening.title },
    { header: 'Applied', cell: (row) => shortDate(row.appliedAt) },
    { header: 'Stage', cell: (row) => <StatusBadge status={row.stage} /> },
    {
      header: 'Next step',
      cell: (row) => (
        <>
          <StageControl application={row} onChanged={applications.reload} />
          <ConvertControl application={row} onConverted={applications.reload} />
        </>
      ),
    },
  ];

  return (
    <Section
      id="candidates-title"
      title="Candidates"
      action={
        <Button
          variant={adding ? 'secondary' : 'primary'}
          aria-expanded={adding}
          aria-controls="add-candidate-form"
          onClick={() => setAdding((open) => !open)}
        >
          {adding ? 'Close form' : 'Add a candidate'}
        </Button>
      }
    >
      {adding ? (
        <div id="add-candidate-form" className="cl-form-panel">
          <AddCandidateForm
            onAdded={() => {
              setAdding(false);
              applications.reload();
            }}
          />
        </div>
      ) : null}
      <Resource state={applications} name="Candidates">
        {(rows) => (
          <DataTable
            caption="Candidates and their stage"
            rows={rows}
            columns={columns}
            rowKey={(row) => row.id}
            emptyTitle="No candidates yet"
            emptyText="Add a candidate to an open opening to start a pipeline."
          />
        )}
      </Resource>
    </Section>
  );
}

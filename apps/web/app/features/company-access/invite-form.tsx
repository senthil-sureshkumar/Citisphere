'use client';

import { PearlDateInput } from '../shared/pearl-controls';
import type { CompanyAccessState } from './use-company-access';

export function InviteForm({ g }: { g: CompanyAccessState }) {
  const { departments, message, activationLink, loading, form, setForm, invite } = g;
  return (
    <form className="invite-form-card" onSubmit={invite}>
      <h3>Invite an employee</h3>
      <div className="field-pair">
        <label>
          First name
          <input
            value={form.firstName}
            onChange={(event) => setForm({ ...form, firstName: event.target.value })}
            required
          />
        </label>
        <label>
          Last name
          <input
            value={form.lastName}
            onChange={(event) => setForm({ ...form, lastName: event.target.value })}
            required
          />
        </label>
      </div>
      <label>
        Work email
        <input
          type="email"
          value={form.email}
          onChange={(event) => setForm({ ...form, email: event.target.value })}
          required
        />
      </label>
      <div className="field-pair">
        <label>
          Employee number
          <input
            value={form.employeeNumber}
            onChange={(event) => setForm({ ...form, employeeNumber: event.target.value })}
            required
          />
        </label>
        <label>
          Job title
          <input
            value={form.jobTitle}
            onChange={(event) => setForm({ ...form, jobTitle: event.target.value })}
            required
          />
        </label>
      </div>
      <label>
        Department
        <select
          value={form.departmentId}
          onChange={(event) => setForm({ ...form, departmentId: event.target.value })}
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
        Joining date
        <PearlDateInput value={form.joinedAt} onValueChange={(joinedAt) => setForm({ ...form, joinedAt })} required />
      </label>
      <div className="field-pair">
        <label>
          Role
          <select
            value={form.roleCode}
            onChange={(event) => {
              const roleCode = event.target.value;
              setForm({ ...form, roleCode, scopeType: roleCode === 'EMPLOYEE' ? 'SELF' : 'ORGANIZATION' });
            }}
          >
            <option value="EMPLOYEE">Employee</option>
            <option value="HR">HR administrator</option>
            <option value="EXECUTIVE">Executive</option>
          </select>
        </label>
        <label>
          Data scope
          <select
            value={form.scopeType}
            onChange={(event) => setForm({ ...form, scopeType: event.target.value })}
            disabled={form.roleCode !== 'EXECUTIVE'}
          >
            <option value="SELF">Own records</option>
            <option value="DEPARTMENT">Selected department</option>
            <option value="ORGANIZATION">Whole organization</option>
          </select>
        </label>
      </div>
      <button className="button small" disabled={loading}>
        Create invitation & send email →
      </button>
      {message && <div className="auth-message">{message}</div>}
      {activationLink && (
        <a className="dev-activation-link" href={activationLink}>
          Open local activation link →
        </a>
      )}
    </form>
  );
}

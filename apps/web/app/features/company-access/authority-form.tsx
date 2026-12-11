'use client';

import { AppButton } from '../../ui-foundation';
import type { CompanyAccessState } from './use-company-access';

export function AuthorityForm({ g }: { g: CompanyAccessState }) {
  const { accessUsers, departments, loading, accessForm, setAccessForm, chooseAccessUser, updateAccess } = g;
  return (
    <form className="invite-form-card company-access-authority" onSubmit={updateAccess}>
      <div>
        <p className="panel-kicker">Leadership assignment</p>
        <h3>Account authority</h3>
        <p>
          Keep employment records in People. Grant HR, organization-executive or department-executive authority here.
        </p>
      </div>
      <label>
        Employee account
        <select value={accessForm.userId} onChange={(event) => chooseAccessUser(event.target.value)} required>
          <option value="">Choose employee</option>
          {accessUsers.map((item) => (
            <option key={item.id} value={item.id}>
              {item.employee.firstName} {item.employee.lastName} · {item.email}
            </option>
          ))}
        </select>
      </label>
      <label>
        Authority
        <select
          value={accessForm.roleCode}
          onChange={(event) => {
            const roleCode = event.target.value;
            setAccessForm({
              ...accessForm,
              roleCode,
              scopeType: roleCode === 'EMPLOYEE' ? 'SELF' : roleCode === 'HR' ? 'ORGANIZATION' : 'DEPARTMENT',
            });
          }}
        >
          <option value="EMPLOYEE">Employee · Self</option>
          <option value="HR">HR · Organization</option>
          <option value="EXECUTIVE">Executive</option>
        </select>
      </label>
      {accessForm.roleCode === 'EXECUTIVE' && (
        <label>
          Executive scope
          <select
            value={accessForm.scopeType}
            onChange={(event) => setAccessForm({ ...accessForm, scopeType: event.target.value })}
          >
            <option value="DEPARTMENT">Department (HOD)</option>
            <option value="ORGANIZATION">Organization (CEO)</option>
          </select>
        </label>
      )}
      {accessForm.scopeType === 'DEPARTMENT' && (
        <label>
          Authorized department
          <select
            value={accessForm.departmentId}
            onChange={(event) => setAccessForm({ ...accessForm, departmentId: event.target.value })}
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
      )}
      <AppButton disabled={loading || !accessForm.userId}>Save authority</AppButton>
    </form>
  );
}

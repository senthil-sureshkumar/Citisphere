'use client';

import { PearlDateInput } from '../shared/pearl-controls';
import type { Person } from '../shared/admin-types';
import { SaveForm, type RawForm } from './save-form';

const EMPLOYMENT_TYPES = ['PERMANENT', 'PROBATION', 'CONTRACT', 'CONSULTANT', 'INTERN', 'APPRENTICE'];

export function StatutoryForm({ person, onSave }: { person: Person; onSave: (raw: RawForm) => Promise<void> }) {
  return (
    <SaveForm
      title="India employment and payroll identity"
      hint="Leave a box blank to keep the stored value. Identifiers are masked after saving and are never shown to executives."
      submitLabel="Save protected records"
      successMessage="Indian statutory and payroll identity updated securely."
      onSave={onSave}
    >
      <label>
        Employment type
        <select name="employmentType" defaultValue={person.employmentType ?? 'PERMANENT'}>
          {EMPLOYMENT_TYPES.map((value) => (
            <option key={value}>{value}</option>
          ))}
        </select>
      </label>
      <label>
        Probation end
        <PearlDateInput
          name="probationEndDate"
          defaultValue={person.probationEndDate?.slice(0, 10) ?? ''}
          ariaLabel="Choose probation end date"
        />
      </label>
      <label>
        PAN
        <input
          name="panNumber"
          placeholder={person.panNumber ?? 'ABCDE1234F'}
          pattern="[A-Z]{5}[0-9]{4}[A-Z]"
          maxLength={10}
        />
      </label>
      <label>
        UAN
        <input
          name="uanNumber"
          placeholder={person.uanNumber ?? '12 digits'}
          pattern="[0-9]{12}"
          inputMode="numeric"
          maxLength={12}
        />
      </label>
      <label>
        ESIC IP number
        <input
          name="esicNumber"
          placeholder={person.esicNumber ?? '10 digits'}
          pattern="[0-9]{10}"
          inputMode="numeric"
          maxLength={10}
        />
      </label>
      <label>
        Income-tax regime
        <select name="taxRegime" defaultValue={person.taxRegime ?? 'NEW'}>
          <option value="NEW">New regime</option>
          <option value="OLD">Old regime</option>
        </select>
      </label>
      <label>
        Bank account last four
        <input
          name="bankAccountLast4"
          defaultValue={person.bankAccountLast4 ?? ''}
          pattern="[0-9]{4}"
          inputMode="numeric"
          maxLength={4}
        />
      </label>
      <label>
        IFSC code
        <input
          name="bankIfsc"
          placeholder={person.bankIfsc ?? 'HDFC0001234'}
          pattern="[A-Z]{4}0[A-Z0-9]{6}"
          maxLength={11}
        />
      </label>
      <label className="full">
        Reason
        <input name="reason" required defaultValue="HR-verified statutory update" />
      </label>
    </SaveForm>
  );
}

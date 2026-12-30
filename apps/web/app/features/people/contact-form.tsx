'use client';

import type { Person } from '../shared/admin-types';
import { PHONE_HINT, PHONE_PATTERN } from '../shared/format';
import { SaveForm, type RawForm } from './save-form';

export function ContactForm({
  person,
  canEdit,
  onSave,
}: {
  person: Person;
  canEdit: boolean;
  onSave: (raw: RawForm) => Promise<void>;
}) {
  return (
    <SaveForm
      title="Private contact details"
      hint="Visible only to the employee and authorized People Operations staff."
      submitLabel="Save private details"
      successMessage="Private contact details updated and audited."
      onSave={onSave}
    >
      <label>
        Personal email
        <input name="personalEmail" type="email" defaultValue={person.personalEmail ?? ''} />
      </label>
      <label>
        Phone
        <input name="phone" type="tel" pattern={PHONE_PATTERN} title={PHONE_HINT} defaultValue={person.phone ?? ''} />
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
        <input
          name="emergencyContactPhone"
          type="tel"
          pattern={PHONE_PATTERN}
          title={PHONE_HINT}
          defaultValue={person.emergencyContactPhone ?? ''}
        />
      </label>
      <label className="full">
        Reason
        <input
          name="reason"
          required
          defaultValue={canEdit ? 'HR-verified contact update' : 'Employee self-service update'}
        />
      </label>
    </SaveForm>
  );
}

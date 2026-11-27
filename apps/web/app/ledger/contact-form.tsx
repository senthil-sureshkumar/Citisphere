'use client';

import { useState } from 'react';
import { apiRequest } from '../api';
import { ActionMessage, TextAreaField, TextField, useAction } from './forms';
import { Button } from './ui';

export type ContactDetails = {
  id: string;
  personalEmail: string | null;
  phone: string | null;
  addressLine?: string | null;
  city: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
};

/**
 * Update your own contact details. Every change needs a short reason, which the API keeps with the change so HR can
 * see who changed what and why. An empty field clears that detail.
 */
export function ContactForm({ details, onSaved }: { details: ContactDetails; onSaved: () => void }) {
  const action = useAction();
  const [personalEmail, setPersonalEmail] = useState(details.personalEmail ?? '');
  const [phone, setPhone] = useState(details.phone ?? '');
  const [addressLine, setAddressLine] = useState(details.addressLine ?? '');
  const [city, setCity] = useState(details.city ?? '');
  const [emergencyName, setEmergencyName] = useState(details.emergencyContactName ?? '');
  const [emergencyPhone, setEmergencyPhone] = useState(details.emergencyContactPhone ?? '');
  const [reason, setReason] = useState('');

  const orNull = (value: string) => value.trim() || null;
  async function submit() {
    const ok = await action.run(
      () =>
        apiRequest(`/people/${details.id}/contact`, {
          method: 'PUT',
          body: JSON.stringify({
            personalEmail: orNull(personalEmail),
            phone: orNull(phone),
            addressLine: orNull(addressLine),
            city: orNull(city),
            emergencyContactName: orNull(emergencyName),
            emergencyContactPhone: orNull(emergencyPhone),
            reason: reason.trim(),
          }),
        }),
      'Your contact details were saved.',
    );
    if (ok) {
      setReason('');
      onSaved();
    }
  }

  return (
    <form
      className="cl-form"
      aria-label="Edit contact details"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="cl-form-row">
        <TextField label="Personal email" value={personalEmail} onChange={setPersonalEmail} maxLength={254} />
        <TextField label="Phone" value={phone} onChange={setPhone} maxLength={40} />
      </div>
      <div className="cl-form-row">
        <TextField label="Address" value={addressLine} onChange={setAddressLine} maxLength={240} />
        <TextField label="City" value={city} onChange={setCity} maxLength={100} />
      </div>
      <div className="cl-form-row">
        <TextField label="Emergency contact" value={emergencyName} onChange={setEmergencyName} maxLength={120} />
        <TextField label="Emergency phone" value={emergencyPhone} onChange={setEmergencyPhone} maxLength={40} />
      </div>
      <TextAreaField
        label="Reason for the change"
        hint="Kept with the change so HR can see why it was made."
        value={reason}
        onChange={setReason}
        maxLength={500}
        required
      />
      <div className="cl-form-actions">
        <Button type="submit" disabled={action.saving || !reason.trim()}>
          {action.saving ? 'Saving…' : 'Save contact details'}
        </Button>
      </div>
      <ActionMessage state={action} />
    </form>
  );
}

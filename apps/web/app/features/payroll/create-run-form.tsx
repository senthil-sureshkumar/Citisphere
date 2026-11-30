'use client';

import { useState } from 'react';
import { AppButton, FeedbackSurface, Modal } from '../../ui-foundation';
import { PearlDateInput } from '../../pearl-controls';
import { money } from './format';
import type { DeductionPreview, Person, RunInput } from './types';

const AMOUNTS: Array<[keyof RunInput, string]> = [
  ['basePay', 'Basic pay'],
  ['hra', 'HRA'],
  ['specialAllowance', 'Special allowance'],
  ['bonus', 'Bonus / incentive'],
  ['lossOfPay', 'Loss of pay'],
  ['professionalTax', 'Professional tax (as your state requires)'],
];

function readInput(form: HTMLFormElement): RunInput {
  const data = Object.fromEntries(new FormData(form)) as Record<string, string>;
  const amount = (key: string) => Number(data[key] || 0);
  return {
    employeeId: data.employeeId,
    periodStart: data.periodStart,
    periodEnd: data.periodEnd,
    payDate: data.payDate,
    basePay: amount('basePay'),
    hra: amount('hra'),
    specialAllowance: amount('specialAllowance'),
    bonus: amount('bonus'),
    lossOfPay: amount('lossOfPay'),
    professionalTax: amount('professionalTax'),
    tds: data.tds ? amount('tds') : undefined,
  };
}

export function CreateRunForm({
  open,
  people,
  onClose,
  onCreate,
  onPreview,
}: {
  open: boolean;
  people: Person[];
  onClose: () => void;
  onCreate: (input: RunInput) => Promise<void>;
  onPreview: (input: RunInput) => Promise<DeductionPreview>;
}) {
  const [pending, setPending] = useState<'preview' | 'create' | null>(null);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<DeductionPreview | null>(null);

  async function run(kind: 'preview' | 'create', form: HTMLFormElement) {
    const input = readInput(form);
    if (!input.basePay) return setError('Enter basic pay first.');
    setPending(kind);
    setError('');
    try {
      if (kind === 'preview') setPreview(await onPreview(input));
      else {
        await onCreate(input);
        form.reset();
        setPreview(null);
        onClose();
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Something went wrong');
    } finally {
      setPending(null);
    }
  }

  return (
    <Modal
      open={open}
      title="New payroll run"
      description="Server calculates PF, eligible ESIC and an income-tax estimate."
      onClose={onClose}
    >
      <form
        className="payroll-form"
        onSubmit={(event) => {
          event.preventDefault();
          void run('create', event.currentTarget);
        }}
      >
        <FeedbackSurface message={error} tone="error" />
        <label>
          Employee
          <select name="employeeId" required defaultValue="">
            <option value="" disabled>
              Select employee
            </option>
            {people
              .filter((person) => person.status === 'ACTIVE')
              .map((person) => (
                <option key={person.id} value={person.id}>
                  {person.firstName} {person.lastName} · {person.employeeNumber}
                </option>
              ))}
          </select>
        </label>
        <div className="payroll-form-grid">
          <label>
            Period start
            <PearlDateInput name="periodStart" ariaLabel="Choose payroll period start" required />
          </label>
          <label>
            Period end
            <PearlDateInput name="periodEnd" ariaLabel="Choose payroll period end" required />
          </label>
          <label>
            Pay date
            <PearlDateInput name="payDate" ariaLabel="Choose pay date" required />
          </label>
          {AMOUNTS.map(([name, label]) => (
            <label key={name}>
              {label}
              <input
                name={name}
                type="number"
                min="0"
                step="0.01"
                inputMode="decimal"
                placeholder="0"
                required={name === 'basePay'}
              />
            </label>
          ))}
          <label>
            Income tax (TDS)
            <input
              name="tds"
              type="number"
              min="0"
              step="0.01"
              inputMode="decimal"
              placeholder="Estimated automatically"
            />
          </label>
        </div>
        {preview && (
          <div className="payroll-preview" role="status">
            <strong>Estimated deductions</strong>
            <span>Provident fund {money(preview.providentFund)}</span>
            <span>ESIC {money(preview.esic)}</span>
            <span>
              Income tax {money(preview.tds)} a month ({money(preview.incomeTax.annualTax)} a year on{' '}
              {money(preview.incomeTax.taxableIncome)} taxable)
            </span>
            <span>Net pay before professional tax {money(preview.estimatedNetPay)}</span>
            {preview.notes.map((note) => (
              <small key={note}>{note}</small>
            ))}
          </div>
        )}
        <footer>
          <AppButton
            type="button"
            variant="secondary"
            loading={pending === 'preview'}
            disabled={pending !== null}
            onClick={(event) => event.currentTarget.form && void run('preview', event.currentTarget.form)}
          >
            Preview deductions
          </AppButton>
          <AppButton type="submit" loading={pending === 'create'} disabled={pending !== null}>
            Create run
          </AppButton>
        </footer>
      </form>
    </Modal>
  );
}

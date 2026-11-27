'use client';

import { useState } from 'react';
import { apiRequest } from '../api';
import { useApi } from './data-view';
import { ActionMessage, TextField, useAction } from './forms';
import { Button } from './ui';

type Person = { id: string; firstName: string; lastName: string; employeeNumber: string; status: string };
type Line = {
  key: number;
  employeeId: string;
  basePay: string;
  hra: string;
  specialAllowance: string;
  bonus: string;
  lossOfPay: string;
  professionalTax: string;
  tds: string;
};

const AMOUNTS = [
  { field: 'basePay', label: 'Base pay', required: true },
  { field: 'hra', label: 'HRA' },
  { field: 'specialAllowance', label: 'Special allowance' },
  { field: 'bonus', label: 'Bonus' },
  { field: 'lossOfPay', label: 'Loss of pay' },
  { field: 'professionalTax', label: 'Professional tax' },
  { field: 'tds', label: 'TDS' },
] as const;

const blank = (key: number): Line => ({
  key,
  employeeId: '',
  basePay: '',
  hra: '',
  specialAllowance: '',
  bonus: '',
  lossOfPay: '',
  professionalTax: '',
  tds: '',
});
/** An amount in rupees with at most two decimals; empty means "not set" and the server's rules apply. */
const validAmount = (value: string) => value.trim() === '' || /^\d+(\.\d{1,2})?$/.test(value.trim());

/**
 * Prepare a payroll run as a draft. Provident fund and ESIC are worked out by the server unless given, so only
 * what HR knows is entered here. The person who prepares a run cannot approve it (enforced by the API).
 */
export function PayrollRunForm({ onCreated }: { onCreated: () => void }) {
  const people = useApi<Person[]>('/people');
  const action = useAction();
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [payDate, setPayDate] = useState('');
  const [lines, setLines] = useState<Line[]>([blank(1)]);
  const [nextKey, setNextKey] = useState(2);
  const [problem, setProblem] = useState('');

  const active = (people.data ?? []).filter((person) => person.status === 'ACTIVE');
  const update = (key: number, patch: Partial<Line>) =>
    setLines((current) => current.map((line) => (line.key === key ? { ...line, ...patch } : line)));

  async function submit() {
    if (periodEnd < periodStart) return setProblem('The pay period cannot end before it starts.');
    if (payDate < periodEnd) return setProblem('The pay date cannot be before the end of the pay period.');
    const chosen = lines.map((line) => line.employeeId);
    if (new Set(chosen).size !== chosen.length) return setProblem('Each person can appear on a run only once.');
    for (const [index, line] of lines.entries()) {
      for (const amount of AMOUNTS)
        if (!validAmount(line[amount.field]))
          return setProblem(`Line ${index + 1}: ${amount.label} must be an amount with at most two decimals.`);
    }
    setProblem('');
    const number = (value: string) => (value.trim() === '' ? undefined : Number(value));
    const ok = await action.run(
      () =>
        apiRequest('/payroll/runs', {
          method: 'POST',
          body: JSON.stringify({
            periodStart,
            periodEnd,
            payDate,
            items: lines.map((line) => ({
              employeeId: line.employeeId,
              basePay: Number(line.basePay),
              hra: number(line.hra),
              specialAllowance: number(line.specialAllowance),
              bonus: number(line.bonus),
              lossOfPay: number(line.lossOfPay),
              professionalTax: number(line.professionalTax),
              tds: number(line.tds),
            })),
          }),
        }),
      'The payroll run was prepared as a draft. Provident fund and ESIC were calculated by the server.',
    );
    if (ok) {
      setPeriodStart('');
      setPeriodEnd('');
      setPayDate('');
      setLines([blank(nextKey)]);
      setNextKey(nextKey + 1);
      onCreated();
    }
  }

  if (people.error) return <p role="alert">People could not be loaded. {people.error}</p>;
  const incomplete =
    !periodStart || !periodEnd || !payDate || lines.some((line) => !line.employeeId || line.basePay.trim() === '');
  return (
    <form
      className="cl-form cl-form-wide"
      aria-label="Prepare a payroll run"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className="cl-form-row">
        <TextField label="Pay period starts" type="date" value={periodStart} onChange={setPeriodStart} required />
        <TextField label="Pay period ends" type="date" value={periodEnd} onChange={setPeriodEnd} required />
        <TextField label="Pay date" type="date" value={payDate} onChange={setPayDate} required />
      </div>
      {lines.map((line, index) => (
        <fieldset key={line.key} className="cl-fieldset">
          <legend>Person {index + 1}</legend>
          <div className="cl-field">
            <label htmlFor={`payroll-person-${line.key}`}>Employee (person {index + 1})</label>
            <select
              id={`payroll-person-${line.key}`}
              required
              value={line.employeeId}
              onChange={(event) => update(line.key, { employeeId: event.target.value })}
            >
              <option value="">Choose a person</option>
              {active.map((person) => (
                <option key={person.id} value={person.id}>
                  {person.firstName} {person.lastName} ({person.employeeNumber})
                </option>
              ))}
            </select>
          </div>
          <div className="cl-form-row">
            {AMOUNTS.map((amount) => (
              <div className="cl-field" key={amount.field}>
                <label htmlFor={`payroll-${amount.field}-${line.key}`}>
                  {amount.label} (person {index + 1})
                </label>
                <input
                  id={`payroll-${amount.field}-${line.key}`}
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  required={'required' in amount}
                  value={line[amount.field]}
                  onChange={(event) => update(line.key, { [amount.field]: event.target.value })}
                />
              </div>
            ))}
          </div>
          {lines.length > 1 ? (
            <Button
              variant="ghost"
              onClick={() => setLines((current) => current.filter((entry) => entry.key !== line.key))}
            >
              Remove person {index + 1}
            </Button>
          ) : null}
        </fieldset>
      ))}
      <div className="cl-form-actions">
        <Button
          variant="secondary"
          onClick={() => {
            setLines((current) => [...current, blank(nextKey)]);
            setNextKey(nextKey + 1);
          }}
        >
          Add another person
        </Button>
      </div>
      {problem ? (
        <p className="cl-form-error" role="alert">
          {problem}
        </p>
      ) : null}
      <div className="cl-form-actions">
        <Button type="submit" disabled={action.saving || incomplete}>
          {action.saving ? 'Preparing…' : 'Prepare draft run'}
        </Button>
      </div>
      <ActionMessage state={action} />
    </form>
  );
}

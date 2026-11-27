'use client';

import { useState } from 'react';
import { apiRequest } from '../api';
import { useApi } from './data-view';
import { ActionMessage, SelectField, TextAreaField, TextField, useAction } from './forms';
import { Button } from './ui';

type Options = {
  departments: Array<{ id: string; name: string }>;
  scenarios: Array<{ id: string; name: string; version: number; departmentId: string | null }>;
};

/** Start a workforce plan as a draft. The API checks the dates and which departments this person may plan for. */
export function PlanForm({ onCreated }: { onCreated: () => void }) {
  const options = useApi<Options>('/workforce-plans/options');
  const action = useAction();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [scenarioId, setScenarioId] = useState('');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [target, setTarget] = useState('');
  // The baseline is the date whose headcount the plan starts from. A chosen scenario carries its own.
  const [baseline, setBaseline] = useState(() => new Date().toISOString().slice(0, 10));
  const [problem, setProblem] = useState('');

  const scenarios = (options.data?.scenarios ?? []).filter(
    (scenario) => !departmentId || scenario.departmentId === departmentId || scenario.departmentId === null,
  );

  async function submit() {
    if (end < start) {
      setProblem('The period cannot end before it starts.');
      return;
    }
    if (target.trim() !== '' && !/^\d+$/.test(target.trim())) {
      setProblem('Target headcount must be a whole number.');
      return;
    }
    setProblem('');
    const ok = await action.run(
      () =>
        apiRequest('/workforce-plans', {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            description: description.trim() || undefined,
            departmentId: departmentId || undefined,
            selectedScenarioId: scenarioId || undefined,
            planningPeriodStart: start,
            planningPeriodEnd: end,
            baselineDate: scenarioId ? undefined : baseline,
            targetHeadcount: target.trim() === '' ? undefined : Number(target),
          }),
        }),
      'The plan was created as a draft.',
    );
    if (ok) {
      setName('');
      setDescription('');
      setDepartmentId('');
      setScenarioId('');
      setStart('');
      setEnd('');
      setTarget('');
      onCreated();
    }
  }

  if (options.error) return <p role="alert">Planning options could not be loaded. {options.error}</p>;

  return (
    <form
      className="cl-form"
      aria-label="New workforce plan"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <TextField label="Plan name" value={name} onChange={setName} maxLength={120} required />
      <TextAreaField label="Description (optional)" value={description} onChange={setDescription} maxLength={1000} />
      <div className="cl-form-row">
        <SelectField
          label="Department"
          hint="Leave empty to plan for the whole organisation."
          value={departmentId}
          onChange={(value) => {
            setDepartmentId(value);
            setScenarioId('');
          }}
          options={(options.data?.departments ?? []).map((department) => ({
            value: department.id,
            label: department.name,
          }))}
          placeholder="Whole organisation"
        />
        <SelectField
          label="Scenario (optional)"
          value={scenarioId}
          onChange={setScenarioId}
          options={scenarios.map((scenario) => ({
            value: scenario.id,
            label: `${scenario.name} (version ${scenario.version})`,
          }))}
          placeholder="No scenario"
        />
      </div>
      <div className="cl-form-row">
        <TextField label="Period starts" type="date" value={start} onChange={setStart} required />
        <TextField label="Period ends" type="date" value={end} onChange={setEnd} required />
        <TextField label="Target headcount (optional)" value={target} onChange={setTarget} maxLength={7} />
      </div>
      {scenarioId ? null : (
        <TextField
          label="Baseline date"
          type="date"
          hint="The date whose headcount the plan starts from. Not needed when you choose a scenario."
          value={baseline}
          onChange={setBaseline}
          required
        />
      )}
      {problem ? (
        <p className="cl-form-error" role="alert">
          {problem}
        </p>
      ) : null}
      <div className="cl-form-actions">
        <Button type="submit" disabled={action.saving || !name.trim() || !start || !end || (!scenarioId && !baseline)}>
          {action.saving ? 'Creating…' : 'Create draft plan'}
        </Button>
      </div>
      <ActionMessage state={action} />
    </form>
  );
}

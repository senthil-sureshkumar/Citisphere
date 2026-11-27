'use client';

import { useCallback, useId, useState, type ReactNode } from 'react';

/**
 * Form pieces shared by every write action in the redesigned pages.
 * A failed save keeps what the person typed and says why; a successful one is announced to screen readers.
 */

export type ActionState = {
  saving: boolean;
  error: string;
  message: string;
  /** Runs `task`; resolves true when it succeeded so the caller can reset or reload. */
  run: (task: () => Promise<unknown>, success: string) => Promise<boolean>;
  clear: () => void;
};

export function useAction(): ActionState {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const run = useCallback(async (task: () => Promise<unknown>, success: string) => {
    setSaving(true);
    setError('');
    setMessage('');
    try {
      await task();
      setMessage(success);
      return true;
    } catch (reason) {
      setError(reason instanceof Error && reason.message ? reason.message : 'That could not be saved. Try again.');
      return false;
    } finally {
      setSaving(false);
    }
  }, []);
  const clear = useCallback(() => {
    setError('');
    setMessage('');
  }, []);
  return { saving, error, message, run, clear };
}

/** Result of a write, announced politely; errors interrupt. Always rendered so the live region exists before use. */
export function ActionMessage({ state }: { state: Pick<ActionState, 'error' | 'message'> }) {
  return (
    <>
      <p className="cl-form-status" role="status">
        {state.message}
      </p>
      {state.error ? (
        <p className="cl-form-error" role="alert">
          {state.error}
        </p>
      ) : null}
    </>
  );
}

type FieldProps = {
  label: string;
  hint?: string;
  children: (props: { id: string; 'aria-describedby'?: string }) => ReactNode;
};

/** A label tied to its control, with an optional hint that is read with the control. */
export function Field({ label, hint, children }: FieldProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  return (
    <div className="cl-field">
      <label htmlFor={id}>{label}</label>
      {children({ id, 'aria-describedby': hint ? hintId : undefined })}
      {hint ? (
        <small id={hintId} className="cl-field-hint">
          {hint}
        </small>
      ) : null}
    </div>
  );
}

export function TextField({
  label,
  hint,
  value,
  onChange,
  maxLength,
  required,
  type = 'text',
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
  required?: boolean;
  type?: 'text' | 'date';
}) {
  return (
    <Field label={label} hint={hint}>
      {(props) => (
        <input
          {...props}
          type={type}
          value={value}
          maxLength={maxLength}
          required={required}
          autoComplete="off"
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </Field>
  );
}

export function TextAreaField({
  label,
  hint,
  value,
  onChange,
  maxLength,
  required,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  maxLength?: number;
  required?: boolean;
}) {
  return (
    <Field label={label} hint={hint}>
      {(props) => (
        <textarea
          {...props}
          rows={3}
          value={value}
          maxLength={maxLength}
          required={required}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </Field>
  );
}

export function SelectField({
  label,
  hint,
  value,
  onChange,
  options,
  placeholder,
  required,
}: {
  label: string;
  hint?: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
  placeholder?: string;
  required?: boolean;
}) {
  return (
    <Field label={label} hint={hint}>
      {(props) => (
        <select {...props} value={value} required={required} onChange={(event) => onChange(event.target.value)}>
          {placeholder ? <option value="">{placeholder}</option> : null}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </Field>
  );
}

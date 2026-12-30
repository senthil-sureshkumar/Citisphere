'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';

function dateValue(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function safeDate(value?: string) {
  if (!value) return null;
  const parsed = new Date(`${value}T12:00:00`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

type PearlDateInputProps = {
  name?: string;
  value?: string;
  defaultValue?: string;
  min?: string;
  max?: string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  onValueChange?: (value: string) => void;
  className?: string;
};

export function PearlDateInput({
  name,
  value,
  defaultValue = '',
  min,
  max,
  required = false,
  disabled = false,
  placeholder = 'Choose a date',
  ariaLabel = 'Choose date',
  onValueChange,
  className = '',
}: PearlDateInputProps) {
  const controlled = value !== undefined;
  const [internalValue, setInternalValue] = useState(defaultValue);
  const currentValue = controlled ? value : internalValue;
  const selected = safeDate(currentValue);
  const initial = selected ?? new Date();
  const [visibleMonth, setVisibleMonth] = useState(() => new Date(initial.getFullYear(), initial.getMonth(), 1));
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputId = useId();

  useEffect(() => {
    const next = safeDate(currentValue);
    if (next) setVisibleMonth(new Date(next.getFullYear(), next.getMonth(), 1));
  }, [currentValue]);

  useEffect(() => {
    function close(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', escape);
    };
  }, []);

  useEffect(() => {
    if (controlled) return;
    const form = rootRef.current?.closest('form');
    if (!form) return;
    const reset = () => window.setTimeout(() => setInternalValue(defaultValue), 0);
    form.addEventListener('reset', reset);
    return () => form.removeEventListener('reset', reset);
  }, [controlled, defaultValue]);

  const days = useMemo(() => {
    const first = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1);
    first.setDate(1 - first.getDay());
    return Array.from({ length: 42 }, (_, index) => {
      const day = new Date(first);
      day.setDate(first.getDate() + index);
      return day;
    });
  }, [visibleMonth]);

  function commit(next: string) {
    if (!controlled) setInternalValue(next);
    onValueChange?.(next);
    rootRef.current?.classList.remove('has-field-error');
    rootRef.current?.querySelector('.field-validation-message')?.remove();
  }

  function select(day: Date) {
    commit(dateValue(day));
    setOpen(false);
  }

  const today = dateValue(new Date());
  const display = selected
    ? selected.toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' })
    : placeholder;

  return (
    <div ref={rootRef} className={`pearl-date-picker ${className}`.trim()} data-empty={!currentValue || undefined}>
      <input
        id={inputId}
        className="pearl-date-value"
        name={name}
        value={currentValue}
        onChange={() => undefined}
        required={required}
        disabled={disabled}
        pattern="\d{4}-\d{2}-\d{2}"
        tabIndex={-1}
        aria-hidden="true"
      />
      <button
        className="pearl-date-trigger"
        type="button"
        disabled={disabled}
        aria-label={`${ariaLabel}${selected ? `, ${display}` : ''}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <span>{display}</span>
        <CalendarDays size={18} />
      </button>
      {open && (
        <div className="pearl-calendar" role="dialog" aria-modal="false" aria-label={ariaLabel}>
          <header>
            <button
              type="button"
              onClick={() => setVisibleMonth((month) => new Date(month.getFullYear(), month.getMonth() - 1, 1))}
              aria-label="Previous month"
            >
              <ChevronLeft size={18} />
            </button>
            <strong>{visibleMonth.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</strong>
            <button
              type="button"
              onClick={() => setVisibleMonth((month) => new Date(month.getFullYear(), month.getMonth() + 1, 1))}
              aria-label="Next month"
            >
              <ChevronRight size={18} />
            </button>
          </header>
          <div className="pearl-calendar-weekdays" aria-hidden="true">
            {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((day) => (
              <span key={day}>{day}</span>
            ))}
          </div>
          <div className="pearl-calendar-days">
            {days.map((day) => {
              const next = dateValue(day);
              const outside = day.getMonth() !== visibleMonth.getMonth();
              const unavailable = Boolean((min && next < min) || (max && next > max));
              return (
                <button
                  key={next}
                  type="button"
                  disabled={unavailable}
                  className={`${outside ? 'outside ' : ''}${next === currentValue ? 'selected ' : ''}${next === today ? 'today' : ''}`}
                  onClick={() => select(day)}
                  aria-label={day.toLocaleDateString(undefined, {
                    weekday: 'long',
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  })}
                  aria-pressed={next === currentValue}
                >
                  {day.getDate()}
                </button>
              );
            })}
          </div>
          <footer>
            <button
              type="button"
              onClick={() => {
                commit('');
                setOpen(false);
              }}
              disabled={!currentValue || required}
            >
              Clear
            </button>
            <button
              type="button"
              onClick={() => select(new Date())}
              disabled={Boolean((min && today < min) || (max && today > max))}
            >
              Today
            </button>
          </footer>
        </div>
      )}
    </div>
  );
}

type PearlDateTimeInputProps = {
  name: string;
  required?: boolean;
  ariaLabel: string;
  defaultTime?: string;
};

export function PearlDateTimeInput({
  name,
  required = false,
  ariaLabel,
  defaultTime = '09:00',
}: PearlDateTimeInputProps) {
  const [date, setDate] = useState('');
  const [time, setTime] = useState(defaultTime);
  const timeOptions = useMemo(
    () =>
      Array.from({ length: 48 }, (_, index) => {
        const hour = String(Math.floor(index / 2)).padStart(2, '0');
        const minute = index % 2 ? '30' : '00';
        return `${hour}:${minute}`;
      }),
    [],
  );
  return (
    <div className="pearl-datetime-picker">
      <input
        className="pearl-date-value"
        name={name}
        value={date ? `${date}T${time}` : ''}
        onChange={() => undefined}
        required={required}
        tabIndex={-1}
        aria-hidden="true"
      />
      <PearlDateInput value={date} onValueChange={setDate} ariaLabel={ariaLabel} required={required} />
      <select value={time} onChange={(event) => setTime(event.target.value)} aria-label={`${ariaLabel} time`}>
        {timeOptions.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );
}

type PearlMonthInputProps = {
  value: string;
  onValueChange: (value: string) => void;
  ariaLabel?: string;
};

export function PearlMonthInput({ value, onValueChange, ariaLabel = 'Choose month' }: PearlMonthInputProps) {
  const [yearText, monthText] = value.split('-');
  const year = Number(yearText);
  const monthIndex = Number(monthText) - 1;
  const valid = Number.isInteger(year) && monthIndex >= 0 && monthIndex < 12;
  const shift = (delta: number) => {
    const base = valid ? new Date(year, monthIndex + delta, 1) : new Date();
    onValueChange(`${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}`);
  };
  const label = valid
    ? new Date(year, monthIndex, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    : 'Choose month';
  return (
    <div className="pearl-month-input" role="group" aria-label={ariaLabel}>
      <button type="button" onClick={() => shift(-1)} aria-label="Previous month">
        <ChevronLeft size={16} />
      </button>
      <strong aria-live="polite">{label}</strong>
      <button type="button" onClick={() => shift(1)} aria-label="Next month">
        <ChevronRight size={16} />
      </button>
    </div>
  );
}

type PearlTimeSelectProps = {
  name: string;
  defaultValue?: string;
  required?: boolean;
  ariaLabel: string;
};

export function PearlTimeSelect({ name, defaultValue = '09:00', required = false, ariaLabel }: PearlTimeSelectProps) {
  const options = useMemo(
    () =>
      Array.from({ length: 96 }, (_, index) => {
        const hour = String(Math.floor(index / 4)).padStart(2, '0');
        return `${hour}:${String((index % 4) * 15).padStart(2, '0')}`;
      }),
    [],
  );
  const list = options.includes(defaultValue) ? options : [...options, defaultValue].sort();
  return (
    <select name={name} defaultValue={defaultValue} required={required} aria-label={ariaLabel}>
      {list.map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </select>
  );
}

function validationCopy(control: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) {
  if (control.validity.valueMissing) return 'Please complete this field.';
  if (control.validity.typeMismatch) return 'Please enter a valid value.';
  if (control.validity.tooShort && (control instanceof HTMLInputElement || control instanceof HTMLTextAreaElement))
    return `Please enter at least ${control.minLength} characters.`;
  if (control.validity.patternMismatch) return control.title || 'Please use the requested format.';
  if (control.validity.rangeUnderflow || control.validity.rangeOverflow)
    return 'Please enter a value within the allowed range.';
  return 'Please check this value.';
}

export function ThemedFormValidation() {
  useEffect(() => {
    type FormControl = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    function hostFor(control: FormControl) {
      return (
        control.closest<HTMLElement>('.pearl-date-picker') ??
        control.closest<HTMLElement>('label') ??
        control.parentElement
      );
    }
    function clear(control: FormControl) {
      if (!control.validity.valid) return;
      const host = hostFor(control);
      host?.classList.remove('has-field-error');
      host?.querySelector(':scope > .field-validation-message')?.remove();
      control.removeAttribute('aria-invalid');
    }
    function invalid(event: Event) {
      const control = event.target as FormControl;
      if (!(
        control instanceof HTMLInputElement ||
        control instanceof HTMLSelectElement ||
        control instanceof HTMLTextAreaElement
      ))
        return;
      event.preventDefault();
      const host = hostFor(control);
      if (!host) return;
      host.classList.add('has-field-error');
      control.setAttribute('aria-invalid', 'true');
      let message = host.querySelector<HTMLElement>(':scope > .field-validation-message');
      if (!message) {
        message = document.createElement('span');
        message.className = 'field-validation-message';
        message.setAttribute('role', 'alert');
        host.appendChild(message);
      }
      message.textContent = validationCopy(control);
      const form = control.form;
      if (form && !form.dataset.validationFocusQueued) {
        form.dataset.validationFocusQueued = 'true';
        window.setTimeout(() => {
          delete form.dataset.validationFocusQueued;
          const first = form.querySelector<HTMLElement>('[aria-invalid="true"]');
          const target =
            first?.closest('.pearl-date-picker')?.querySelector<HTMLElement>('.pearl-date-trigger') ?? first;
          target?.focus({ preventScroll: true });
          target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, 0);
      }
    }
    function changed(event: Event) {
      const control = event.target as FormControl;
      if (
        control instanceof HTMLInputElement ||
        control instanceof HTMLSelectElement ||
        control instanceof HTMLTextAreaElement
      )
        clear(control);
    }
    document.addEventListener('invalid', invalid, true);
    document.addEventListener('input', changed, true);
    document.addEventListener('change', changed, true);
    return () => {
      document.removeEventListener('invalid', invalid, true);
      document.removeEventListener('input', changed, true);
      document.removeEventListener('change', changed, true);
    };
  }, []);
  return null;
}

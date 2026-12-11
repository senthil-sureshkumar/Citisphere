'use client';

import { LoaderCircle, Search } from 'lucide-react';
import {
  forwardRef,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { classes } from './classes';

export type AppButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'icon';
  loading?: boolean;
  loadingLabel?: string;
};

export const AppButton = forwardRef<HTMLButtonElement, AppButtonProps>(function AppButton(
  { variant = 'primary', loading = false, loadingLabel = 'Working…', className, children, disabled, ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      className={classes('ui-button', `ui-button-${variant}`, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <LoaderCircle className="ui-spin" size={16} aria-hidden="true" /> : null}
      {loading ? <span>{loadingLabel}</span> : children}
    </button>
  );
});

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...props },
  ref,
) {
  return <input ref={ref} className={classes('ui-input', className)} {...props} />;
});

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className, ...props },
  ref,
) {
  return <select ref={ref} className={classes('ui-select', className)} {...props} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea(
  { className, ...props },
  ref,
) {
  return <textarea ref={ref} className={classes('ui-textarea', className)} {...props} />;
});

export function FormField({
  label,
  htmlFor,
  helper,
  error,
  required,
  children,
  className,
}: {
  label: string;
  htmlFor?: string;
  helper?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={classes('ui-form-field', error && 'has-error', className)} htmlFor={htmlFor}>
      <span>
        {label} {required && <em aria-hidden="true">*</em>}
      </span>
      {children}
      {error ? <small role="alert">{error}</small> : helper ? <small>{helper}</small> : null}
    </label>
  );
}

export function SearchField({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <label className={classes('ui-search-field', className)}>
      <Search size={17} aria-hidden="true" />
      <span className="sr-only">{props['aria-label'] ?? 'Search'}</span>
      <Input type="search" {...props} />
    </label>
  );
}

export function FilterBar({ children, result }: { children: ReactNode; result?: ReactNode }) {
  return (
    <div className="ui-filter-bar">
      <div>{children}</div>
      {result && <span className="ui-filter-result">{result}</span>}
    </div>
  );
}

export type TabOption<T extends string = string> = { value: T; label: string; count?: number };

export function Tabs<T extends string>({
  label,
  tabs,
  value,
  onChange,
}: {
  label: string;
  tabs: Array<TabOption<T>>;
  value: T;
  onChange: (value: T) => void;
}) {
  return (
    <div className="ui-tabs" role="tablist" aria-label={label}>
      {tabs.map((tab) => (
        <button
          key={tab.value}
          type="button"
          role="tab"
          aria-selected={tab.value === value}
          className={tab.value === value ? 'active' : ''}
          onClick={() => onChange(tab.value)}
        >
          {tab.label}
          {typeof tab.count === 'number' && <span>{tab.count}</span>}
        </button>
      ))}
    </div>
  );
}

import type { ButtonHTMLAttributes, PropsWithChildren } from 'react';

export function Button({
  children,
  className = '',
  ...props
}: PropsWithChildren<ButtonHTMLAttributes<HTMLButtonElement>>) {
  return (
    <button className={`cs-button ${className}`.trim()} {...props}>
      {children}
    </button>
  );
}

export function Brand() {
  return (
    <span className="cs-brand">
      <i aria-hidden="true" />
      <b>
        Citi<span>Sphere</span>
      </b>
    </span>
  );
}

import Link from 'next/link';
import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';
import { DataConfidence } from './data-confidence';

export { Skeleton } from './skeleton';

/**
 * The shared pieces of the redesigned interface. Every class is defined in calm-ledger.css from cl-tokens.css;
 * nothing here sets a colour or size. Existing `cl-*` class names stay valid, these only give them one typed entry.
 */

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
const variantClass: Record<ButtonVariant, string> = {
  primary: 'cl-button',
  secondary: 'cl-button is-secondary',
  danger: 'cl-button is-danger',
  ghost: 'cl-button is-ghost',
};

type ButtonProps = { variant?: ButtonVariant } & (
  | ({ href: string } & AnchorHTMLAttributes<HTMLAnchorElement>)
  | ({ href?: undefined } & ButtonHTMLAttributes<HTMLButtonElement>)
);

/** Primary, secondary, danger or ghost action. Pass `href` for navigation, otherwise it is a real <button>. */
export function Button({ variant = 'primary', className, ...props }: ButtonProps) {
  const cls = `${variantClass[variant]}${className ? ` ${className}` : ''}`;
  if (props.href !== undefined) {
    const anchor = props as AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };
    // Pages under /app are client routes. Anything else (the classic hash-routed views) needs a real navigation.
    if (anchor.href.startsWith('/app')) return <Link {...anchor} href={anchor.href} className={cls} />;
    return <a {...anchor} className={cls} />;
  }
  const { type = 'button', ...rest } = props as ButtonHTMLAttributes<HTMLButtonElement>;
  return <button {...rest} type={type} className={cls} />;
}

export type ChipTone = 'neutral' | 'brand' | 'ok' | 'warn' | 'bad' | 'info';
const toneClass: Record<ChipTone, string> = {
  neutral: '',
  brand: ' is-brand',
  ok: ' is-ok',
  warn: ' is-warn',
  bad: ' is-bad',
  info: ' is-info',
};
// State is never carried by colour alone: every tone has its own glyph.
const toneGlyph: Record<ChipTone, string> = { neutral: '○', brand: '◆', ok: '✓', warn: '!', bad: '✕', info: 'i' };

export function StatusChip({ tone = 'neutral', children }: { tone?: ChipTone; children: ReactNode }) {
  return (
    <span className={`cl-badge${toneClass[tone]}`}>
      <span aria-hidden="true">{toneGlyph[tone]}</span>
      {children}
    </span>
  );
}

/** A plain surface. */
export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={`cl-panel${className ? ` ${className}` : ''}`}>{children}</div>;
}

/** A card with a heading and an optional action in the header. */
export function Panel({
  title,
  action,
  children,
  id,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  id?: string;
}) {
  const heading = id ? `${id}-title` : undefined;
  return (
    <section className="cl-panel" aria-labelledby={heading} id={id}>
      <header className="cl-panel-head">
        <h2 id={heading}>{title}</h2>
        {action ? <div className="cl-panel-action">{action}</div> : null}
      </header>
      {children}
    </section>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="cl-state">
      <strong>{title}</strong>
      {children ? <p>{children}</p> : null}
      {action ? <div className="cl-state-action">{action}</div> : null}
    </div>
  );
}

/**
 * Whether a figure covers everything it claims to. `complete` comes from the API; when the API did not say, the
 * badge reads Unavailable. It never turns a missing value into a verified one.
 */
export function CoverageBadge({ complete, detail }: { complete?: boolean | null; detail?: string }) {
  const state = complete === true ? 'verified' : complete === false ? 'incomplete' : 'unavailable';
  return <DataConfidence state={state} detail={detail} />;
}

export { ErrorPanel, LoadingPanel } from './states';

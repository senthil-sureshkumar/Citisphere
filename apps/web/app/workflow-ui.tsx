import { Info, Search } from 'lucide-react';

export function WorkflowHeading({
  eyebrow,
  title,
  copy,
  action,
}: {
  eyebrow: string;
  title: string;
  copy: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="connected-heading">
      <div>
        <p className="panel-kicker">{eyebrow}</p>
        <h2>{title}</h2>
        <p>{copy}</p>
      </div>
      {action}
    </div>
  );
}

export function WorkflowLoading({ label = 'Loading live workspace' }: { label?: string }) {
  return (
    <div className="connected-empty">
      <span className="live-spinner" />
      <b>{label}</b>
      <span>Reading your permitted company records.</span>
    </div>
  );
}

export function WorkflowEmpty({ label }: { label: string }) {
  return (
    <div className="connected-empty">
      <Search size={23} />
      <b>{label}</b>
      <span>No records are available in this view. Use the available actions or check again later.</span>
    </div>
  );
}

export function WorkflowNotice({ text }: { text: string }) {
  return text ? (
    <div className="inline-feedback" role="status" aria-live="polite">
      <Info size={17} />
      {text}
    </div>
  ) : null;
}

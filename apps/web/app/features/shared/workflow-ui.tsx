import { EmptyState, FeedbackSurface, LoadingState, PageHeader } from '../../ui-foundation';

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
    <PageHeader eyebrow={eyebrow} title={title} description={copy} action={action} className="connected-heading" />
  );
}

export function WorkflowLoading({ label = 'Loading live workspace' }: { label?: string }) {
  return <LoadingState title={label} description="Reading your permitted company records." />;
}

export function WorkflowEmpty({ label }: { label: string }) {
  return (
    <EmptyState
      title={label}
      description="No records are available in this view. Use the available actions or check again later."
    />
  );
}

export function WorkflowNotice({ text }: { text: string }) {
  return <FeedbackSurface message={text} />;
}

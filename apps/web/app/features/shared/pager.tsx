'use client';

import { AppButton } from '../../ui-foundation';

export function Pager({
  page,
  pageSize,
  total,
  onChange,
}: {
  page: number;
  pageSize: number;
  total: number;
  onChange: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  const first = (page - 1) * pageSize + 1;
  const last = Math.min(total, page * pageSize);
  return (
    <nav className="shared-pager" aria-label="Pagination">
      <span>
        {first}–{last} of {total}
      </span>
      <AppButton variant="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Previous
      </AppButton>
      <AppButton variant="secondary" disabled={page >= pages} onClick={() => onChange(page + 1)}>
        Next
      </AppButton>
    </nav>
  );
}

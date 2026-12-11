'use client';

import { searchItemsFor } from '../workspace/workspace-catalog';
import type { RoleName } from '../workspace/workspace-role';
import { useMemo, useState } from 'react';
import { ChevronRight, LayoutDashboard, Search, X } from 'lucide-react';
import { formatStatus } from '../../ui-foundation';

export function SearchDialog({
  role,
  lens,
  query,
  setQuery,
  onClose,
  onChoose,
}: {
  role: RoleName;
  lens: 'personal' | 'role';
  query: string;
  setQuery: (value: string) => void;
  onClose: () => void;
  onChoose: (item: { title: string; type: string; target: string }) => void;
}) {
  const items = useMemo(() => searchItemsFor(role, lens), [role, lens]);
  const [selected, setSelected] = useState(0);
  const normalized = query.trim().toLowerCase();
  const results = (
    normalized
      ? items.filter((item) => `${item.title} ${item.subtitle} ${item.type}`.toLowerCase().includes(normalized))
      : items
  ).slice(0, 12);
  function keys(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setSelected((index) => Math.min(index + 1, Math.max(0, results.length - 1)));
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      setSelected((index) => Math.max(index - 1, 0));
    }
    if (event.key === 'Enter' && results[selected]) {
      event.preventDefault();
      onChoose(results[selected]);
    }
  }
  return (
    <div
      className="search-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="global-search" role="dialog" aria-modal="true" aria-label="Search CitiSphere">
        <header>
          <Search size={21} />
          <input
            autoFocus
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelected(0);
            }}
            onKeyDown={keys}
            placeholder={`Search ${role === 'Employee' || lens === 'personal' ? 'My Space' : role === 'HR' ? 'People Operations' : 'Organization'}`}
          />
          <kbd>ESC</kbd>
          <button aria-label="Close search" onClick={onClose}>
            <X size={19} />
          </button>
        </header>
        <div className="search-meta">
          <span>{results.length} results</span>
          <span>{lens === 'personal' ? 'Personal access' : `Role-aware access · ${role}`}</span>
        </div>
        <div className="search-results">
          {results.length ? (
            results.map((item, index) => (
              <button
                key={`${item.type}-${item.title}-${index}`}
                className={selected === index ? 'selected' : ''}
                onMouseEnter={() => setSelected(index)}
                onClick={() => onChoose(item)}
              >
                <span className="page">
                  <LayoutDashboard size={17} />
                </span>
                <div>
                  <b>{item.title}</b>
                  <small>{item.subtitle}</small>
                </div>
                <em>{formatStatus(item.type)}</em>
                <ChevronRight size={17} />
              </button>
            ))
          ) : (
            <div className="search-empty">
              <Search size={24} />
              <b>No matching results</b>
              <p>Try an employee, feature, document, request or report.</p>
            </div>
          )}
        </div>
        <footer>
          <span>
            <kbd>↑↓</kbd> navigate
          </span>
          <span>
            <kbd>↵</kbd> open result
          </span>
          <span>
            <kbd>/</kbd> search anywhere
          </span>
        </footer>
      </section>
    </div>
  );
}

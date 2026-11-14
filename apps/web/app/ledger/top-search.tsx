'use client';

import { Search } from 'lucide-react';
import { useEffect, useId, useRef, useState, type FocusEvent } from 'react';
import { apiGet } from '../api';
import { classicViewHref } from './nav';
import type { WorkspaceRole } from './session';

type Result = { id: string; type: 'PERSON' | 'DOCUMENT' | 'JOB'; title: string; detail: string; destination: string };

// The search API returns the section a result belongs to; the record itself still opens in the classic workspace.
const classicView: Record<string, string> = { people: 'People', documents: 'Operations', recruitment: 'Recruitment' };
const typeLabel: Record<Result['type'], string> = { PERSON: 'Person', DOCUMENT: 'Document', JOB: 'Job' };
const MIN_LENGTH = 2;
const DEBOUNCE_MS = 250;

type State = { status: 'idle' } | { status: 'loading' } | { status: 'failed' } | { status: 'ready'; results: Result[] };

/** Searches people, documents and jobs the signed-in user may see; the API applies the permissions. */
export function TopSearch({ role }: { role: WorkspaceRole }) {
  const inputId = useId();
  const form = useRef<HTMLFormElement>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<State>({ status: 'idle' });
  const term = query.trim();

  useEffect(() => {
    if (term.length < MIN_LENGTH) {
      setState({ status: 'idle' });
      return;
    }
    let current = true;
    setState({ status: 'loading' });
    const timer = window.setTimeout(() => {
      apiGet<Result[]>(`/search?q=${encodeURIComponent(term)}`)
        .then((results) => current && setState({ status: 'ready', results }))
        .catch(() => current && setState({ status: 'failed' }));
    }, DEBOUNCE_MS);
    return () => {
      current = false;
      window.clearTimeout(timer);
    };
  }, [term]);

  const closeWhenFocusLeaves = (event: FocusEvent) => {
    if (!form.current?.contains(event.relatedTarget as Node | null)) setOpen(false);
  };
  const showResults = open && term.length >= MIN_LENGTH;

  return (
    <form
      ref={form}
      className="cl-search"
      role="search"
      onSubmit={(event) => event.preventDefault()}
      onBlur={closeWhenFocusLeaves}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          setQuery('');
          setOpen(false);
        }
      }}
    >
      <label className="cl-sr-only" htmlFor={inputId}>
        Search people, documents and jobs
      </label>
      <Search size={16} aria-hidden="true" />
      <input
        id={inputId}
        type="search"
        autoComplete="off"
        placeholder="Search people, documents, jobs…"
        spellCheck={false}
        value={query}
        onChange={(event) => {
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
      />
      {showResults ? (
        <div className="cl-search-results" aria-live="polite">
          {state.status === 'loading' ? <p>Searching…</p> : null}
          {state.status === 'failed' ? <p role="alert">Search is unavailable right now.</p> : null}
          {state.status === 'ready' && state.results.length === 0 ? <p>No results for “{term}”.</p> : null}
          {state.status === 'ready' && state.results.length > 0 ? (
            <ul>
              {state.results.slice(0, 8).map((result) => (
                <li key={`${result.type}-${result.id}`}>
                  <a href={classicViewHref(role, classicView[result.destination] ?? 'People')}>
                    <span>
                      <strong>{result.title}</strong>
                      <small>{result.detail}</small>
                    </span>
                    <span className="cl-badge">{typeLabel[result.type]}</span>
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}

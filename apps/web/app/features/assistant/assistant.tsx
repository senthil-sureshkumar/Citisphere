'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MessageCircleQuestion, Send, X } from 'lucide-react';
import type { RoleName } from '../workspace/workspace-role';
import { answer, suggestions, type Answer } from './answers';
import './assistant.css';

type Message = Answer & { id: number; from: 'you' | 'assistant' };

export function Assistant({ role, onOpen }: { role: RoleName; onOpen: (view: string) => void }) {
  // The panel is drawn on the workspace itself: inside the header it would sit underneath the page content.
  const [host, setHost] = useState<Element | null>(null);
  const open = host !== null;
  const [messages, setMessages] = useState<Message[]>([]);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState('');
  const launcher = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const nextId = useRef(0);

  useEffect(() => {
    if (open) input.current?.focus();
  }, [open]);
  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight });
  }, [messages, busy]);

  function close() {
    setHost(null);
    window.setTimeout(() => launcher.current?.focus(), 0);
  }

  async function ask(question: string) {
    if (!question.trim() || busy) return;
    setDraft('');
    setBusy(true);
    setMessages((current) => [...current, { id: nextId.current++, from: 'you', text: question }]);
    const reply = await answer(question, role);
    setMessages((current) => [...current, { id: nextId.current++, from: 'assistant', ...reply }]);
    setBusy(false);
  }

  return (
    <>
      <button
        ref={launcher}
        type="button"
        className="assistant-launcher"
        title="Help"
        aria-expanded={open}
        onClick={(event) => setHost(event.currentTarget.closest('.workspace-shell') ?? document.body)}
      >
        <MessageCircleQuestion size={18} aria-hidden="true" />
        Help
      </button>
      {host &&
        createPortal(
          <section
            className="assistant-panel"
            role="dialog"
            aria-label="Help assistant"
            onKeyDown={(event) => event.key === 'Escape' && close()}
          >
            <header>
              <div>
                <h2>Help assistant</h2>
                <p>Answers from your own records. It is not an AI model and sends nothing outside CitiSphere.</p>
              </div>
              <button type="button" className="assistant-icon" aria-label="Close help" onClick={close}>
                <X size={18} />
              </button>
            </header>
            <div className="assistant-log" ref={log} role="log" aria-live="polite" tabIndex={0}>
              {messages.map((message) => (
                <div key={message.id} className={`assistant-message ${message.from}`}>
                  <p>{message.text}</p>
                  {message.open && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpen(message.open!.view);
                        close();
                      }}
                    >
                      {message.open.label}
                    </button>
                  )}
                </div>
              ))}
              {busy && <p className="assistant-busy">Looking…</p>}
            </div>
            {messages.length === 0 && (
              <div className="assistant-suggestions">
                {suggestions[role].map((item) => (
                  <button type="button" key={item} onClick={() => void ask(item)}>
                    {item}
                  </button>
                ))}
              </div>
            )}
            <form
              onSubmit={(event) => {
                event.preventDefault();
                void ask(draft);
              }}
            >
              <input
                ref={input}
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                aria-label="Ask a question"
                placeholder="Ask a question"
                maxLength={200}
              />
              <button type="submit" className="assistant-icon" aria-label="Send" disabled={busy || !draft.trim()}>
                <Send size={18} />
              </button>
            </form>
          </section>,
          host,
        )}
    </>
  );
}

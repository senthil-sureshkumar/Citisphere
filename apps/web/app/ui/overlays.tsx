'use client';

import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { classes } from './classes';
import { AppButton } from './controls';

export function useOverlay(open: boolean, onClose: () => void, closeOnEscape: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const panel = ref.current;
    panel
      ?.querySelector<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
      ?.focus();
    function keydown(event: KeyboardEvent) {
      if (event.key === 'Escape' && closeOnEscape) onClose();
      if (event.key !== 'Tab' || !panel) return;
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
        ),
      );
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('keydown', keydown);
    document.body.classList.add('ui-overlay-open');
    return () => {
      document.removeEventListener('keydown', keydown);
      document.body.classList.remove('ui-overlay-open');
      previous?.focus();
    };
  }, [closeOnEscape, onClose, open]);
  return ref;
}

export type OverlayProps = {
  open: boolean;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  onClose: () => void;
  closeOnEscape?: boolean;
};

export function OverlayPanel({
  kind,
  open,
  title,
  description,
  children,
  footer,
  onClose,
  closeOnEscape = true,
}: OverlayProps & { kind: 'modal' | 'drawer' }) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useOverlay(open, onClose, closeOnEscape);
  if (!open) return null;
  return createPortal(
    <div
      className={classes('ui-overlay', `ui-${kind}-overlay`)}
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        ref={panelRef}
        className={classes('ui-overlay-panel', `ui-${kind}`)}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
      >
        <header>
          <div>
            <h2 id={titleId}>{title}</h2>
            {description && <p id={descriptionId}>{description}</p>}
          </div>
          <AppButton variant="icon" type="button" onClick={onClose} aria-label={`Close ${title}`}>
            <X size={18} />
          </AppButton>
        </header>
        <div className="ui-overlay-body">{children}</div>
        {footer && <footer>{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
}

export function Modal(props: OverlayProps) {
  return <OverlayPanel kind="modal" {...props} />;
}

export function Drawer(props: OverlayProps) {
  return <OverlayPanel kind="drawer" {...props} />;
}

import { AlertTriangle, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  danger = false,
  pending = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  danger?: boolean;
  pending?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const cancelHandler = useRef(onCancel);
  cancelHandler.current = onCancel;

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cancel.current?.focus();
    const keyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !pending) cancelHandler.current();
      if (event.key !== 'Tab' || !dialog.current) return;
      const focusable = [...dialog.current.querySelectorAll<HTMLElement>('button:not(:disabled)')];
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
    };
    document.addEventListener('keydown', keyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', keyDown);
      previousFocus?.focus();
    };
  }, [open, pending]);

  if (!open) return null;
  return createPortal(
    <div
      className="confirm-dialog-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !pending) onCancel();
      }}
    >
      <div
        ref={dialog}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-description"
        className="confirm-dialog-card"
      >
        <div className="flex items-start gap-4">
          <span className={`confirm-dialog-icon ${danger ? 'danger' : ''}`} aria-hidden="true">
            <AlertTriangle size={24} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="confirm-dialog-title" className="text-xl font-bold">{title}</h2>
            <p id="confirm-dialog-description" className="mt-2 leading-6 text-slate-600">{description}</p>
          </div>
          <button type="button" aria-label="Close dialog" className="confirm-dialog-close" disabled={pending} onClick={onCancel}><X size={20} /></button>
        </div>
        <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
          <button ref={cancel} type="button" className="admin-secondary-button justify-center" disabled={pending} onClick={onCancel}>{cancelLabel}</button>
          <button type="button" className={danger ? 'confirm-dialog-danger' : 'admin-primary-button justify-center'} disabled={pending} onClick={onConfirm}>{pending ? 'Please wait…' : confirmLabel}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

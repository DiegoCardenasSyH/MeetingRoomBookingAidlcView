/*
 * Modal — diálogo nativo <dialog> con el estilo del design system
 * (usado en cancelaciones, creación/edición de salas y festivos).
 * Fallback compatible con entornos sin showModal (p. ej. jsdom).
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './Icon';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  labelledBy?: string;
  title?: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  testId?: string;
}

export function Modal({
  open,
  onClose,
  labelledBy,
  title,
  subtitle,
  children,
  footer,
  testId,
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    } else if (dialog.open) {
      // close() lo saca de la capa superior; removeAttribute solo como reserva.
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className="dialog"
      aria-labelledby={labelledBy}
      data-testid={testId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="dialog-header">
        <div>
          {title ? (
            <h2 id={labelledBy} className="t-title-lg c-on-surface" style={{ margin: 0 }}>
              {title}
            </h2>
          ) : null}
          {subtitle ? <p className="t-body-sm c-muted" style={{ margin: '4px 0 0' }}>{subtitle}</p> : null}
        </div>
        <button
          type="button"
          className="dialog-close"
          aria-label="Cerrar"
          onClick={onClose}
          data-testid={testId ? `${testId}-close` : undefined}
        >
          <Icon name="close" size={20} />
        </button>
      </div>
      <div className="dialog-body">{children}</div>
      {footer ? <div className="dialog-footer">{footer}</div> : null}
    </dialog>
  );
}

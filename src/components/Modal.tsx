import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Design System modal (mockup "Modals", NFR3.2): role="dialog",
 * aria-modal="true", labelled by the title, focus trapped inside, ESC closes,
 * focus restored to the trigger element on unmount.
 */

export interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** Max width per size (sm/md/lg). */
  size?: 'sm' | 'md' | 'lg';
  testId?: string;
}

const SIZE_CLASSES = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl' } as const;

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

export function Modal({
  title,
  onClose,
  children,
  footer,
  size = 'md',
  testId = 'modal',
}: ModalProps): JSX.Element {
  const titleId = `${testId}-title`;
  const panelRef = useRef<HTMLDivElement>(null);

  // Initial focus + focus restore on close. The first focusable that is NOT
  // the close button receives focus (mockup E4: "initial focus on first
  // editable field"); the close button is the fallback for content-only
  // dialogs.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const focusables = Array.from(
      panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? [],
    );
    const target =
      focusables.find((element) => element.getAttribute('aria-label') !== 'Close') ??
      focusables[0];
    target?.focus();
    return () => {
      previous?.focus();
    };
  }, []);

  // Focus trap + ESC to close (NFR3.2).
  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key !== 'Tab') {
      return;
    }
    const focusables = Array.from(
      panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR) ?? [],
    );
    if (focusables.length === 0) {
      return;
    }
    const first = focusables[0]!;
    const last = focusables[focusables.length - 1]!;
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      data-testid={`${testId}-overlay`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid={testId}
        onKeyDown={handleKeyDown}
        className={`w-full ${SIZE_CLASSES[size]} rounded-lg bg-white p-6 shadow-xl`}
      >
        <div className="mb-4 flex items-start justify-between">
          <h2 id={titleId} className="text-lg font-semibold text-gray-900">
            {title}
          </h2>
          <button
            type="button"
            data-testid={`${testId}-close`}
            aria-label="Close"
            onClick={onClose}
            className="rounded-md p-1 text-gray-500 hover:bg-gray-100"
          >
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>
        <div>{children}</div>
        {footer ? <div className="mt-6 flex justify-end gap-3">{footer}</div> : null}
      </div>
    </div>,
    document.body,
  );
}

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';

/**
 * Design System toasts (mockup "Toasts", FR9.2): top-right stack, 5 s
 * auto-dismiss (paused on hover), max 3 visible (the oldest drops), types
 * success/error/warning/info, announced politely via role="status" and
 * assertively via role="alert" for errors (NFR3.2).
 */

export type ToastType = 'success' | 'error' | 'warning' | 'info';

export interface ToastOptions {
  type: ToastType;
  message: string;
}

interface ToastEntry extends ToastOptions {
  id: number;
}

const MAX_VISIBLE = 3;
const AUTO_DISMISS_MS = 5_000;

const TOAST_STYLES: Record<ToastType, string> = {
  success: 'bg-success',
  error: 'bg-error',
  warning: 'bg-warning',
  info: 'bg-info',
};

const ToastContext = createContext<{ showToast: (options: ToastOptions) => void } | null>(null);

export function useToast(): { showToast: (options: ToastOptions) => void } {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return context;
}

export function ToastProvider({ children }: { children: ReactNode }): JSX.Element {
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const nextId = useRef(1);

  const removeToast = useCallback((id: number) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback((options: ToastOptions) => {
    const id = nextId.current++;
    setToasts((current) => [...current, { ...options, id }].slice(-MAX_VISIBLE));
  }, []);

  const value = useMemo(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        data-testid="toast-stack"
        role="region"
        aria-label="Notifications"
        className="pointer-events-none fixed right-4 top-4 z-[60] flex w-80 flex-col gap-2"
      >
        {toasts.map((toast) => (
          <Toast key={toast.id} toast={toast} onDismiss={removeToast} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function Toast({ toast, onDismiss }: { toast: ToastEntry; onDismiss: (id: number) => void }): JSX.Element {
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (hovered) {
      return undefined;
    }
    const timer = window.setTimeout(() => onDismiss(toast.id), AUTO_DISMISS_MS);
    return () => window.clearTimeout(timer);
  }, [hovered, toast.id, onDismiss]);

  return (
    <div
      role={toast.type === 'error' ? 'alert' : 'status'}
      data-testid={`toast-${toast.type}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className={`pointer-events-auto flex items-center justify-between gap-2 rounded-md px-4 py-3 text-sm text-white shadow-lg ${TOAST_STYLES[toast.type]}`}
    >
      <span data-testid="toast-message">{toast.message}</span>
      <button
        type="button"
        aria-label="Dismiss notification"
        data-testid="toast-dismiss"
        onClick={() => onDismiss(toast.id)}
        className="text-white/80 hover:text-white"
      >
        ×
      </button>
    </div>
  );
}

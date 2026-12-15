import type { InputHTMLAttributes, ReactNode } from 'react';
import { useId } from 'react';

/**
 * Design System input (mockup "Inputs"): always-visible label, helper text,
 * inline error announced via aria-live="polite" (NFR3.2). Focus ring per
 * tokens; error border in error color.
 */

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  helper?: string;
  error?: string | null;
  testId?: string;
}

export function Input({
  label,
  helper,
  error,
  testId = 'input',
  id,
  className = '',
  ...rest
}: InputProps): JSX.Element {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const helperId = helper ? `${inputId}-helper` : undefined;
  const errorId = error ? `${inputId}-error` : undefined;
  return (
    <div className="flex w-full flex-col gap-1">
      <label htmlFor={inputId} className="text-sm font-medium text-secondary">
        {label}
      </label>
      <input
        {...rest}
        id={inputId}
        data-testid={testId}
        aria-invalid={error ? true : undefined}
        aria-describedby={[helperId, errorId].filter(Boolean).join(' ') || undefined}
        className={`h-10 rounded-md border border-gray-300 px-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40 ${
          error ? 'border-error' : ''
        } ${className}`}
      />
      {helper ? (
        <p id={helperId} className="text-xs text-gray-500">
          {helper}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} aria-live="polite" data-testid={`${testId}-error`} className="text-xs text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** Visible-label wrapper used by selects to share the same a11y contract. */
export interface FieldShellProps {
  label: string;
  htmlFor: string;
  helper?: string;
  error?: string | null;
  helperId: string;
  errorId: string;
  errorTestId?: string;
  children: ReactNode;
}

export function FieldShell({
  label,
  htmlFor,
  helper,
  error,
  helperId,
  errorId,
  errorTestId,
  children,
}: FieldShellProps): JSX.Element {
  return (
    <div className="flex w-full flex-col gap-1">
      <label htmlFor={htmlFor} className="text-sm font-medium text-secondary">
        {label}
      </label>
      {children}
      {helper ? (
        <p id={helperId} className="text-xs text-gray-500">
          {helper}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} aria-live="polite" data-testid={errorTestId} className="text-xs text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

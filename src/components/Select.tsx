import { useId } from 'react';
import { FieldShell } from './Input';

/**
 * Design System select (mockup "Select"): native select, visible label,
 * helper/error text, aria-invalid and aria-describedby wiring.
 */

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps {
  label: string;
  options: SelectOption[];
  value?: string;
  onChange?: (value: string) => void;
  onBlur?: () => void;
  helper?: string;
  error?: string | null;
  disabled?: boolean;
  testId?: string;
  name?: string;
}

export function Select({
  label,
  options,
  value,
  onChange,
  onBlur,
  helper,
  error,
  disabled,
  testId = 'select',
  name,
}: SelectProps): JSX.Element {
  const id = useId();
  const helperId = helper ? `${id}-helper` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  return (
    <FieldShell
      label={label}
      htmlFor={id}
      helper={helper}
      error={error}
      helperId={helperId ?? ''}
      errorId={errorId ?? ''}
      errorTestId={`${testId}-error`}
    >
      <select
        id={id}
        name={name}
        data-testid={testId}
        value={value ?? ''}
        disabled={disabled}
        aria-invalid={error ? true : undefined}
        aria-describedby={[helperId, errorId].filter(Boolean).join(' ') || undefined}
        onBlur={onBlur}
        onChange={(event) => onChange?.(event.target.value)}
        className={`h-10 rounded-md border border-gray-300 bg-white px-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40 ${
          error ? 'border-error' : ''
        }`}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

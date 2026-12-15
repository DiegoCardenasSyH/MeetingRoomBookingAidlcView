import { useId } from 'react';
import { FieldShell } from './Input';
import { minutesToHHmm } from '../domain/serializers';

/**
 * Design System time select (mockup E4): 30-minute increments over the
 * business-hours window; the end select can exclude options at or before
 * the chosen start ("min = start + 30 min").
 */

export interface TimeSelectProps {
  label: string;
  /** Inclusive window start, minutes since midnight (e.g. 480 = 08:00). */
  windowStartMinutes: number;
  /** Inclusive window end, minutes since midnight (e.g. 1080 = 18:00). */
  windowEndMinutes: number;
  /** First selectable minute (e.g. start + 30 for the end select). */
  minMinutes?: number;
  value?: string;
  onChange?: (value: string) => void;
  helper?: string;
  error?: string | null;
  testId?: string;
}

export function TimeSelect({
  label,
  windowStartMinutes,
  windowEndMinutes,
  minMinutes,
  value,
  onChange,
  helper,
  error,
  testId = 'time-select',
}: TimeSelectProps): JSX.Element {
  const id = useId();
  const helperId = helper ? `${id}-helper` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const options: Array<{ value: string; label: string }> = [];
  for (let minutes = windowStartMinutes; minutes <= windowEndMinutes; minutes += 30) {
    if (minMinutes !== undefined && minutes < minMinutes) {
      continue;
    }
    const label = minutesToHHmm(minutes);
    options.push({ value: label, label });
  }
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
        data-testid={testId}
        value={value ?? ''}
        aria-invalid={error ? true : undefined}
        aria-describedby={[helperId, errorId].filter(Boolean).join(' ') || undefined}
        onChange={(event) => onChange?.(event.target.value)}
        className={`h-10 rounded-md border border-gray-300 bg-white px-3 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/40 ${
          error ? 'border-error' : ''
        }`}
      >
        <option value="">Select time…</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

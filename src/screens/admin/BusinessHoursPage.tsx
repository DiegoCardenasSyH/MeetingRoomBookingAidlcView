import { useEffect, useState } from 'react';
import { getBusinessHours, updateBusinessHours } from '../../api/endpoints';
import { invalidateReferenceData } from '../../api/reference';
import { ApiError } from '../../api/client';
import { Button, Skeleton } from '../../components';
import { useToast } from '../../components/Toast';
import type { WeekdayName } from '../../domain/types';

const WEEKDAYS: Array<{ value: WeekdayName; label: string }> = [
  { value: 'monday', label: 'Monday' },
  { value: 'tuesday', label: 'Tuesday' },
  { value: 'wednesday', label: 'Wednesday' },
  { value: 'thursday', label: 'Thursday' },
  { value: 'friday', label: 'Friday' },
  { value: 'saturday', label: 'Saturday' },
  { value: 'sunday', label: 'Sunday' },
];

/**
 * A6 — Business hours (FR7.1): timezone (IANA), weekdays monday-sunday,
 * start/end times; PUT /config/business-hours with inline 400 handling;
 * "Reset to Defaults" reloads the currently effective values from the API.
 */
export function BusinessHoursPage(): JSX.Element {
  const { showToast } = useToast();
  const [timezone, setTimezone] = useState('UTC');
  const [timezones, setTimezones] = useState<string[]>(['UTC']);
  const [days, setDays] = useState<WeekdayName[]>([]);
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('18:00');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const applyConfig = (config: {
    timezone: string;
    days: WeekdayName[];
    startTime: string;
    endTime: string;
  }): void => {
    setTimezone(config.timezone);
    setDays(config.days);
    setStartTime(config.startTime);
    setEndTime(config.endTime);
  };

  const load = (): void => {
    setLoading(true);
    getBusinessHours()
      .then((config) => {
        applyConfig(config);
        setLoading(false);
      })
      .catch(() => {
        setLoading(false);
        showToast({ type: 'error', message: 'Failed to load business hours' });
      });
  };

  useEffect(() => {
    load();
    // IANA zone list from the platform (mockup: timezone select).
    try {
      const zones = Intl.supportedValuesOf('timeZone');
      if (zones.length > 0) {
        setTimezones(zones);
      }
    } catch {
      // Fallback stays ['UTC'].
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleDay = (day: WeekdayName): void => {
    setDays((current) =>
      current.includes(day) ? current.filter((item) => item !== day) : [...current, day],
    );
  };

  const handleSave = async (): Promise<void> => {
    if (days.length === 0) {
      setError('Select at least one day');
      return;
    }
    if (startTime >= endTime) {
      setError('End time must be after start time');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const saved = await updateBusinessHours({
        configKey: 'business-hours',
        days,
        startTime,
        endTime,
        timezone,
      });
      applyConfig(saved);
      invalidateReferenceData();
      showToast({ type: 'success', message: 'Business hours updated' });
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 400) {
        setError(cause.problem.errors?.join('; ') ?? cause.problem.detail ?? 'Invalid configuration');
      } else {
        showToast({ type: 'error', message: 'Failed to update business hours' });
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <Skeleton testId="business-hours-loading" className="h-72" />;
  }

  return (
    <div className="max-w-xl">
      <h1 className="mb-4 text-xl font-semibold text-gray-900">Business hours</h1>
      <form
        className="flex flex-col gap-5 rounded-lg bg-white p-6 shadow-sm"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSave();
        }}
      >
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-secondary">Timezone (IANA)</span>
          <select
            data-testid="bh-timezone"
            value={timezone}
            onChange={(event) => setTimezone(event.target.value)}
            className="h-9 rounded-md border border-gray-300 px-2"
          >
            {(timezones.includes(timezone) ? timezones : [timezone, ...timezones]).map((zone) => (
              <option key={zone} value={zone}>
                {zone}
              </option>
            ))}
          </select>
        </label>
        <fieldset className="flex flex-col gap-2">
          <legend className="text-sm font-medium text-secondary">Business days</legend>
          <div className="flex flex-wrap gap-3" data-testid="bh-days">
            {WEEKDAYS.map((weekday) => (
              <label key={weekday.value} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  data-testid={`bh-day-${weekday.value}`}
                  checked={days.includes(weekday.value)}
                  onChange={() => toggleDay(weekday.value)}
                />
                {weekday.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="flex gap-4">
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-secondary">Start time (UTC)</span>
            <input
              data-testid="bh-start"
              type="time"
              value={startTime}
              onChange={(event) => setStartTime(event.target.value)}
              className="h-9 rounded-md border border-gray-300 px-3"
            />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            <span className="font-medium text-secondary">End time (UTC)</span>
            <input
              data-testid="bh-end"
              type="time"
              value={endTime}
              onChange={(event) => setEndTime(event.target.value)}
              className="h-9 rounded-md border border-gray-300 px-3"
            />
          </label>
        </div>
        {error ? (
          <p aria-live="polite" data-testid="bh-error" className="text-xs text-error">
            {error}
          </p>
        ) : null}
        <div className="flex gap-3">
          <Button type="submit" testId="bh-save" loading={saving}>
            Save
          </Button>
          <Button variant="secondary" type="button" testId="bh-reset" onClick={load}>
            Reset to Defaults
          </Button>
        </div>
      </form>
    </div>
  );
}

import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { createBooking } from '../api/endpoints';
import { Button } from '../components/Button';
import { Input } from '../components/Input';
import { Modal } from '../components/Modal';
import { TimeSelect } from '../components/TimeSelect';
import { useToast } from '../components/Toast';
import { hhmmToMinutes, minutesToHHmm, toMinuteUtc } from '../domain/serializers';
import { suggestionsToAlternatives } from '../domain/calendar';
import { createIdempotencyKey } from '../domain/uuid';
import { ApiError } from '../api/client';
import type { Booking, BusinessHoursConfig, Room, TimeSlotSuggestion } from '../domain/types';

/**
 * E4 — Create booking modal (FR4.1-FR4.4): room and date are read-only; the
 * time selects step in 30-minute increments inside business hours; the
 * Idempotency-Key is auto-generated per attempt and editable for retries
 * (ASM4). 201/200 -> toast + E6; 409 -> toast + up to 3 suggestions as quick
 * actions; 400 -> inline field error.
 */
export interface BookingModalProps {
  room: Room;
  date: string;
  /** ISO minute-precision start preloaded from a calendar cell. */
  initialStart?: string;
  businessHours: BusinessHoursConfig;
  onClose: () => void;
}

export function BookingModal({
  room,
  date,
  initialStart,
  businessHours,
  onClose,
}: BookingModalProps): JSX.Element {
  const { showToast } = useToast();
  const navigate = useNavigate();

  const windowStart = hhmmToMinutes(businessHours.startTime);
  const windowEnd = hhmmToMinutes(businessHours.endTime);

  const [start, setStart] = useState<string>(() =>
    initialStart ? toMinuteUtc(new Date(initialStart)).slice(11, 16) : '',
  );
  const [end, setEnd] = useState<string>('');
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => createIdempotencyKey());
  const [validationError, setValidationError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<TimeSlotSuggestion[] | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const minEnd = useMemo(() => (start ? hhmmToMinutes(start) + 30 : undefined), [start]);

  const applySuggestion = (slot: TimeSlotSuggestion): void => {
    setStart(minutesToHHmm(hhmmToMinutes(slot.start.slice(11, 16))));
    setEnd(minutesToHHmm(hhmmToMinutes(slot.end.slice(11, 16))));
    // A re-schedule is a NEW attempt: fresh idempotency key (ASM4).
    setIdempotencyKey(createIdempotencyKey());
    setValidationError(null);
    setApiError(null);
    setSuggestions(null);
  };

  const handleSubmit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (submitting) {
      return;
    }
    if (!start || !end) {
      setValidationError('Start and end times are required');
      return;
    }
    if (hhmmToMinutes(end) <= hhmmToMinutes(start)) {
      setValidationError('End time must be after start time');
      return;
    }
    setSubmitting(true);
    setValidationError(null);
    setApiError(null);
    try {
      const booking: Booking = await createBooking(
        {
          roomId: room.roomId,
          startTime: `${date}T${start}:00Z`,
          endTime: `${date}T${end}:00Z`,
        },
        idempotencyKey,
      );
      showToast({ type: 'success', message: 'Booking confirmed!' });
      navigate(`/bookings/${booking.bookingId}`);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        showToast({ type: 'error', message: 'Room booked for this time. Try another slot.' });
        setSuggestions(cause.problem.suggestions ?? null);
      } else if (cause instanceof ApiError && cause.status === 400) {
        setApiError(
          cause.problem.errors && cause.problem.errors.length > 0
            ? cause.problem.errors.join('; ')
            : (cause.problem.detail ?? 'Invalid booking request'),
        );
      } else {
        showToast({ type: 'error', message: 'Booking failed. Please try again.' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title="Create booking"
      onClose={onClose}
      testId="booking-modal"
      footer={
        <>
          <Button variant="secondary" testId="booking-cancel" onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="booking-form"
            testId="booking-submit"
            loading={submitting}
          >
            {submitting ? 'Booking…' : 'Confirm Booking'}
          </Button>
        </>
      }
    >
      <form id="booking-form" onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
        <div className="rounded-md bg-gray-50 p-3 text-sm">
          <p>
            <span className="font-medium text-secondary">Room:</span>{' '}
            <span data-testid="booking-room-name">{room.name}</span>{' '}
            <span className="text-secondary">(capacity {room.capacity}, {room.location})</span>
          </p>
          <p>
            <span className="font-medium text-secondary">Date:</span>{' '}
            <span data-testid="booking-date">{date} (UTC)</span>
          </p>
        </div>
        <TimeSelect
          label="Start time"
          windowStartMinutes={windowStart}
          windowEndMinutes={windowEnd}
          value={start}
          onChange={setStart}
          testId="booking-start"
          error={validationError && !end ? validationError : null}
        />
        <TimeSelect
          label="End time"
          windowStartMinutes={windowStart}
          windowEndMinutes={windowEnd}
          minMinutes={minEnd}
          value={end}
          onChange={setEnd}
          testId="booking-end"
          error={validationError && end ? validationError : null}
        />
        {apiError ? (
          <p aria-live="polite" data-testid="booking-api-error" className="text-xs text-error">
            {apiError}
          </p>
        ) : null}
        <Input
          label="Idempotency key"
          testId="booking-idempotency-key"
          helper="Auto-generated per attempt. Keep it to retry the same booking."
          value={idempotencyKey}
          onChange={(event) => setIdempotencyKey(event.target.value)}
          required
        />
        {suggestions && suggestions.length > 0 ? (
          <div data-testid="booking-suggestions" className="flex flex-col gap-2">
            <p className="text-sm text-secondary">Suggested free slots:</p>
            <div className="flex flex-wrap gap-2">
              {suggestionsToAlternatives(suggestions).map((slot) => (
                <Button
                  key={slot.label}
                  variant="secondary"
                  size="sm"
                  testId={`suggestion-${slot.label.replace('–', '-')}`}
                  onClick={() => applySuggestion(slot)}
                >
                  Book {slot.label}
                </Button>
              ))}
            </div>
          </div>
        ) : null}
      </form>
    </Modal>
  );
}

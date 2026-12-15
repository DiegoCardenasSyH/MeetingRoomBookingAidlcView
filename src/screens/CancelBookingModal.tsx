import { useState } from 'react';
import { cancelBooking } from '../api/endpoints';
import { ApiError } from '../api/client';
import { Button } from '../components/Button';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import type { Booking } from '../domain/types';
import { bookingDateLabel, timeRangeLabel } from './bookingDisplay';

/**
 * E7 — Cancel confirmation (FR5.4): "Keep Booking" / "Yes, Cancel" over a
 * booking summary; executes DELETE /bookings/{id} WITHOUT a reason body (the
 * approved E7 has no reason field; the API accepts it optionally). Success
 * toasts and hands back to the caller; 409 (already started) toasts.
 * Errors are announced assertively via the error toast (NFR3.2).
 */
export interface CancelBookingModalProps {
  booking: Booking;
  roomName: string;
  onClose: () => void;
  /** Called after a successful cancellation so the caller can refresh. */
  onCancelled: () => void;
}

export function CancelBookingModal({
  booking,
  roomName,
  onClose,
  onCancelled,
}: CancelBookingModalProps): JSX.Element {
  const { showToast } = useToast();
  const [submitting, setSubmitting] = useState(false);

  const handleCancel = async (): Promise<void> => {
    if (submitting) {
      return;
    }
    setSubmitting(true);
    try {
      await cancelBooking(booking.bookingId);
      showToast({ type: 'success', message: 'Booking cancelled. Room is now available.' });
      onCancelled();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        showToast({ type: 'error', message: 'Cannot cancel: booking already started' });
      } else {
        showToast({ type: 'error', message: 'Cancellation failed. Please try again.' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal title="Cancel booking" onClose={onClose} testId="cancel-modal" size="sm">
      <div aria-live="assertive">
        <p className="text-sm text-gray-900">Are you sure you want to cancel this booking?</p>
        <p data-testid="cancel-summary" className="mt-3 rounded-md bg-gray-50 p-3 text-sm text-secondary">
          {roomName}, {bookingDateLabel(booking)}, {timeRangeLabel(booking)} (UTC)
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="secondary" testId="cancel-keep" onClick={onClose}>
            Keep Booking
          </Button>
          <Button variant="destructive" testId="cancel-confirm" loading={submitting} onClick={handleCancel}>
            {submitting ? 'Cancelling…' : 'Yes, Cancel'}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

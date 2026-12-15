import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { getBooking } from '../api/endpoints';
import { loadRoomCatalog } from '../api/reference';
import { Badge, Button, Skeleton } from '../components';
import { useToast } from '../components/Toast';
import type { Booking, Room } from '../domain/types';
import {
  bookingDateLabel,
  bookingDisplayStatus,
  isCancellableByOwner,
  timeRangeLabel,
} from './bookingDisplay';
import { CancelBookingModal } from './CancelBookingModal';

/**
 * E6 — Booking detail (FR5.3): room with capacity and location, date, time
 * range, status badge and created_at; Cancel (upcoming only) opens E7.
 * 404 and 403 surface as toasts per the approved states.
 */
export function BookingDetailPage(): JSX.Element {
  const { bookingId } = useParams();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [room, setRoom] = useState<Room | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelOpen, setCancelOpen] = useState(false);

  useEffect(() => {
    if (!bookingId) {
      return;
    }
    let alive = true;
    setLoading(true);
    Promise.all([getBooking(bookingId), loadRoomCatalog()])
      .then(([bookingData, rooms]) => {
        if (!alive) return;
        setBooking(bookingData);
        setRoom(rooms.get(bookingData.roomId) ?? null);
        setLoading(false);
      })
      .catch((cause) => {
        if (!alive) return;
        setLoading(false);
        if (cause instanceof ApiError && cause.status === 404) {
          showToast({ type: 'error', message: 'Booking not found' });
        } else if (cause instanceof ApiError && cause.status === 403) {
          showToast({ type: 'error', message: 'Access denied' });
        } else {
          showToast({ type: 'error', message: 'Failed to load booking' });
        }
      });
    return () => {
      alive = false;
    };
  }, [bookingId, showToast]);

  if (loading) {
    return (
      <div className="flex flex-col gap-3" data-testid="booking-loading">
        <Skeleton className="h-40" />
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="flex flex-col items-start gap-4">
        <p data-testid="booking-missing" className="text-sm text-secondary">
          This booking could not be displayed.
        </p>
        <Button variant="secondary" testId="back-to-bookings" onClick={() => navigate('/bookings')}>
          Back to My Bookings
        </Button>
      </div>
    );
  }

  const status = bookingDisplayStatus(booking);
  const kind = status === 'Cancelled' ? 'cancelled' : status === 'Upcoming' ? 'upcoming' : 'past';

  return (
    <div className="flex max-w-xl flex-col gap-6">
      <h1 className="text-xl font-semibold text-gray-900">Booking detail</h1>
      <div data-testid="booking-detail" className="rounded-lg bg-white p-6 shadow-md">
        <dl className="flex flex-col gap-3 text-sm">
          <div className="flex justify-between">
            <dt className="font-medium text-secondary">Room</dt>
            <dd data-testid="detail-room" className="text-gray-900">
              {room?.name ?? booking.roomId}
              {room ? (
                <span className="text-secondary">
                  {' '}
                  (capacity {room.capacity}, {room.location})
                </span>
              ) : null}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="font-medium text-secondary">Date</dt>
            <dd data-testid="detail-date">{bookingDateLabel(booking)} (UTC)</dd>
          </div>
          <div className="flex justify-between">
            <dt className="font-medium text-secondary">Time range</dt>
            <dd data-testid="detail-time-range">{timeRangeLabel(booking)}</dd>
          </div>
          <div className="flex justify-between">
            <dt className="font-medium text-secondary">Status</dt>
            <dd>
              <Badge kind={kind} label={status} testId="detail-status" />
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="font-medium text-secondary">Created at</dt>
            <dd data-testid="detail-created-at">{booking.createdAt.replace('T', ' ')}</dd>
          </div>
        </dl>
        {isCancellableByOwner(booking) ? (
          <Button variant="destructive" className="mt-6" testId="detail-cancel" onClick={() => setCancelOpen(true)}>
            Cancel booking
          </Button>
        ) : null}
      </div>
      <Link to="/bookings" data-testid="back-link" className="text-sm text-primary hover:underline">
        Back to My Bookings
      </Link>
      {cancelOpen ? (
        <CancelBookingModal
          booking={booking}
          roomName={room?.name ?? booking.roomId}
          onClose={() => setCancelOpen(false)}
          onCancelled={() => {
            setCancelOpen(false);
            navigate('/bookings');
          }}
        />
      ) : null}
    </div>
  );
}

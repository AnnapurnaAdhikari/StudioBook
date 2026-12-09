import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  CalendarPlus,
  MessageSquarePlus,
  PencilLine,
  ShieldCheck,
  StickyNote,
} from 'lucide-react';
import Modal from '../ui/Modal.jsx';
import Button from '../ui/Button.jsx';
import Badge from '../ui/Badge.jsx';
import Textarea from '../ui/Textarea.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import { InlineLoader } from '../ui/Spinner.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { getErrorMessage } from '../../api/client.js';
import { addBookingNote, fetchBookingHistory } from '../../api/bookings.js';
import { formatDate, formatDateTime, roleLabel } from '../../lib/format.js';
import {
  BOOKING_STATUS_LABELS,
  BOOKING_STATUS_TONES,
} from '../../lib/schedule.js';

const EVENT_META = {
  CREATED: {
    label: 'Booking created',
    icon: CalendarPlus,
    ring: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  },
  STATUS_CHANGED: {
    label: 'Status changed',
    icon: PencilLine,
    ring: 'bg-sky-50 text-sky-700 ring-sky-200',
  },
  NOTE: {
    label: 'Staff note',
    icon: StickyNote,
    ring: 'bg-amber-50 text-amber-800 ring-amber-200',
  },
};

function StatusBadge({ status }) {
  if (!status) return null;
  return (
    <Badge tone={BOOKING_STATUS_TONES[status] ?? 'neutral'}>
      {BOOKING_STATUS_LABELS[status] ?? status}
    </Badge>
  );
}

function EventBody({ event }) {
  if (event.type === 'CREATED') {
    return (
      <p className="flex flex-wrap items-center gap-1.5 text-sm text-ink-700">
        Booking created
        {event.toStatus ? (
          <>
            <span className="text-ink-400">as</span>
            <StatusBadge status={event.toStatus} />
          </>
        ) : null}
      </p>
    );
  }

  if (event.type === 'STATUS_CHANGED') {
    return (
      <p className="flex flex-wrap items-center gap-1.5 text-sm text-ink-700">
        <StatusBadge status={event.fromStatus} />
        <ArrowRight className="h-3.5 w-3.5 text-ink-400" aria-hidden="true" />
        <StatusBadge status={event.toStatus} />
      </p>
    );
  }

  return (
    <p className="whitespace-pre-line text-sm text-ink-800">{event.note}</p>
  );
}

export default function BookingHistoryModal({
  open,
  onClose,
  bookingId,
  onNoteAdded,
}) {
  const { isStaff } = useAuth();
  const { notify } = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [note, setNote] = useState('');
  const [noteError, setNoteError] = useState('');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    if (!bookingId) return;
    setLoadError('');
    try {
      const history = await fetchBookingHistory(bookingId);
      setData(history);
    } catch (error) {
      setLoadError(getErrorMessage(error, 'Unable to load the booking history.'));
    } finally {
      setLoading(false);
    }
  }, [bookingId]);

  useEffect(() => {
    if (!open || !bookingId) return;
    setData(null);
    setLoading(true);
    setNote('');
    setNoteError('');
    load();
  }, [open, bookingId, load]);

  async function handleAddNote(event) {
    event.preventDefault();
    setNoteError('');
    if (!note.trim()) {
      setNoteError('Write a note before saving.');
      return;
    }

    setSaving(true);
    try {
      const created = await addBookingNote(bookingId, note);
      notify.success(
        `Note added to ${data?.booking.member.name ?? 'the booking'}.`,
      );
      setNote('');
      await load();
      onNoteAdded?.(created);
    } catch (error) {
      setNoteError(getErrorMessage(error, 'Unable to add the note.'));
    } finally {
      setSaving(false);
    }
  }

  const booking = data?.booking;
  const timeline = data?.timeline ?? [];

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Booking history"
      description={
        booking
          ? `${booking.member.name} · ${booking.session.class.title} · ${formatDate(booking.session.date)} at ${booking.session.startTime}`
          : undefined
      }
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      {loading ? (
        <InlineLoader label="Loading booking history…" />
      ) : loadError ? (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <p className="text-sm text-red-600">{loadError}</p>
          <Button variant="secondary" size="sm" onClick={load}>
            Try again
          </Button>
        </div>
      ) : booking ? (
        <div className="max-h-[70vh] space-y-4 overflow-y-auto pr-1">
          <div className="rounded-lg border border-stone-200 bg-stone-50/70 p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="font-medium text-ink-900">{booking.member.name}</p>
                <p className="text-xs text-ink-500">{booking.member.email}</p>
                <p className="mt-1 text-xs text-ink-500">
                  {booking.session.class.title} ·{' '}
                  {formatDate(booking.session.date)} ·{' '}
                  {booking.session.startTime} · {booking.session.room.name}
                </p>
              </div>
              <StatusBadge status={booking.status} />
            </div>
            <p className="mt-2 text-xs text-ink-500">
              Booked {formatDateTime(booking.bookedAt)}
              {booking.cancelledAt
                ? ` · Cancelled ${formatDateTime(booking.cancelledAt)}`
                : ''}
              {booking.settledAt
                ? ` · Settled ${formatDateTime(booking.settledAt)}`
                : ''}
            </p>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2 text-xs text-emerald-900">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              <span className="font-semibold">Append-only record.</span> Entries
              cannot be edited or deleted after they are written, including by
              studio staff.
            </p>
          </div>

          {isStaff ? (
            <form
              onSubmit={handleAddNote}
              className="rounded-lg border border-stone-200 p-3"
            >
              <Textarea
                label="Add a staff note"
                placeholder="Context, a phone call, an access need…"
                rows={3}
                value={note}
                maxLength={1000}
                onChange={(event) => setNote(event.target.value)}
                error={noteError || undefined}
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-ink-400">
                  {note.length}/1000 characters · notes are permanent
                </span>
                <Button type="submit" size="sm" loading={saving}>
                  <MessageSquarePlus className="h-3.5 w-3.5" />
                  Add note
                </Button>
              </div>
            </form>
          ) : (
            <p className="rounded-lg border border-stone-200 px-3 py-2 text-xs text-ink-500">
              Instructors can read this timeline. Only studio staff can add
              notes.
            </p>
          )}

          {timeline.length === 0 ? (
            <EmptyState
              icon={StickyNote}
              title="No timeline entries"
              description="Timeline entries appear when the booking is created or changed."
            />
          ) : (
            <ol className="space-y-3">
              {timeline.map((event) => {
                const meta = EVENT_META[event.type] ?? EVENT_META.NOTE;
                const Icon = meta.icon;
                return (
                  <li key={event.id} className="flex gap-3">
                    <span
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-1 ring-inset ${meta.ring}`}
                    >
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1 border-b border-stone-100 pb-3 last:border-0 last:pb-0">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-ink-500">
                          {meta.label}
                        </p>
                        <time
                          dateTime={event.createdAt}
                          className="text-xs text-ink-400"
                        >
                          {formatDateTime(event.createdAt)}
                        </time>
                      </div>
                      <div className="mt-1">
                        <EventBody event={event} />
                      </div>
                      <p className="mt-1 text-xs text-ink-500">
                        {event.actor
                          ? `By ${event.actor.name} · ${roleLabel(event.actor.role)}`
                          : 'Recorded by the studio system'}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}

          {isStaff ? (
            <p className="text-xs text-ink-400">
              Need the session too?{' '}
              <Link
                to={`/classes/${booking.session.class.id}`}
                className="font-medium text-brand-700 underline-offset-2 hover:underline"
                onClick={onClose}
              >
                Open {booking.session.class.title}
              </Link>
            </p>
          ) : null}
        </div>
      ) : null}
    </Modal>
  );
}

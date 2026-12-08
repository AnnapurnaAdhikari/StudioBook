import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, Check, UserPlus, UserX, XCircle } from 'lucide-react';
import Modal from '../ui/Modal.jsx';
import Button from '../ui/Button.jsx';
import Select from '../ui/Select.jsx';
import Badge from '../ui/Badge.jsx';
import EmptyState from '../ui/EmptyState.jsx';
import { InlineLoader } from '../ui/Spinner.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { getErrorMessage } from '../../api/client.js';
import { fetchSession } from '../../api/sessions.js';
import {
  cancelBooking,
  createBooking,
  fetchBookings,
  settleBooking,
} from '../../api/bookings.js';
import { fetchMembers } from '../../api/members.js';
import { formatDate, formatDateTime } from '../../lib/format.js';
import {
  BOOKING_STATUS_LABELS,
  BOOKING_STATUS_TONES,
  isMembershipExpired,
  sessionHasStarted,
} from '../../lib/schedule.js';

const ACTIVE_STATUSES = ['BOOKED', 'WAITLISTED'];

export default function SessionBookingsModal({
  open,
  onClose,
  sessionId,
  onChanged,
}) {
  const { notify } = useToast();
  const [session, setSession] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [members, setMembers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const [selectedMemberId, setSelectedMemberId] = useState('');
  const [addError, setAddError] = useState('');
  const [saving, setSaving] = useState(false);
  const [actingId, setActingId] = useState(null);

  const load = useCallback(async () => {
    if (!sessionId) return;
    setLoadError('');
    try {
      const [sessionData, bookingData, memberData] = await Promise.all([
        fetchSession(sessionId),
        fetchBookings(sessionId),
        fetchMembers(),
      ]);
      setSession(sessionData);
      setBookings(bookingData);
      setMembers(memberData);
    } catch (error) {
      setLoadError(getErrorMessage(error, 'Unable to load bookings.'));
    } finally {
      setLoading(false);
    }
  }, [sessionId]);

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setSelectedMemberId('');
    setAddError('');
    load();
  }, [open, load]);

  const started = session ? sessionHasStarted(session) : false;

  const activeMemberIds = useMemo(
    () =>
      new Set(
        bookings
          .filter((booking) => ACTIVE_STATUSES.includes(booking.status))
          .map((booking) => booking.memberId),
      ),
    [bookings],
  );

  async function refresh() {
    await load();
    onChanged?.();
  }

  async function handleAdd(event) {
    event.preventDefault();
    setAddError('');
    if (!selectedMemberId) {
      setAddError('Choose a member to book.');
      return;
    }

    setSaving(true);
    try {
      const booking = await createBooking({
        memberId: selectedMemberId,
        sessionId,
      });
      notify.success(
        booking.status === 'BOOKED'
          ? `${booking.member.name} was booked.`
          : `${booking.member.name} was added to the waitlist.`,
      );
      setSelectedMemberId('');
      await refresh();
    } catch (error) {
      setAddError(getErrorMessage(error, 'Unable to create the booking.'));
    } finally {
      setSaving(false);
    }
  }

  async function handleCancel(booking) {
    setActingId(booking.id);
    try {
      const result = await cancelBooking(booking.id);
      notify.success(
        result.promoted
          ? `${booking.member.name}'s booking was cancelled. ${result.promoted.member.name} was promoted from the waitlist.`
          : `${booking.member.name}'s booking was cancelled.`,
      );
      await refresh();
    } catch (error) {
      notify.error(getErrorMessage(error, 'Unable to cancel the booking.'));
    } finally {
      setActingId(null);
    }
  }

  async function handleSettle(booking, status) {
    setActingId(booking.id);
    try {
      await settleBooking(booking.id, status);
      notify.success(
        `${booking.member.name} was marked ${status === 'ATTENDED' ? 'attended' : 'no-show'}.`,
      );
      await refresh();
    } catch (error) {
      notify.error(getErrorMessage(error, 'Unable to settle the booking.'));
    } finally {
      setActingId(null);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Session bookings"
      description={
        session
          ? `${session.class.title} · ${formatDate(session.date)} at ${session.startTime} · ${session.room.name}`
          : undefined
      }
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      {loading ? (
        <InlineLoader label="Loading bookings…" />
      ) : loadError ? (
        <div className="flex flex-col items-center gap-3 py-8 text-center">
          <p className="text-sm text-red-600">{loadError}</p>
          <Button variant="secondary" size="sm" onClick={load}>
            Try again
          </Button>
        </div>
      ) : session ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Summary label="Booked" value={`${session.bookedCount} / ${session.capacity}`} />
            <Summary label="Waitlisted" value={session.waitlistCount} />
            <Summary label="Attended" value={session.attendedCount} />
            <Summary label="No-shows" value={session.noShowCount} />
          </div>

          <form
            onSubmit={handleAdd}
            className="rounded-lg border border-stone-200 bg-stone-50/70 p-3"
          >
            <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-ink-600">
              <UserPlus className="h-3.5 w-3.5 text-ink-400" />
              Book a member
            </p>
            {members.length === 0 ? (
              <p className="text-sm text-ink-500">
                No members exist yet.{' '}
                <Link to="/members" className="font-medium underline">
                  Add a member
                </Link>{' '}
                first.
              </p>
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row">
                <Select
                  aria-label="Member to book"
                  className="flex-1"
                  value={selectedMemberId}
                  onChange={(event) => setSelectedMemberId(event.target.value)}
                  disabled={saving}
                >
                  <option value="" disabled>
                    Select a member
                  </option>
                  {members.map((member) => {
                    const expired = isMembershipExpired(member);
                    const alreadyActive = activeMemberIds.has(member.id);
                    return (
                      <option
                        key={member.id}
                        value={member.id}
                        disabled={expired || alreadyActive}
                      >
                        {member.name}
                        {expired
                          ? ' — membership expired'
                          : alreadyActive
                            ? ' — already booked'
                            : ` — expires ${formatDate(member.membershipExpiry)}`}
                      </option>
                    );
                  })}
                </Select>
                <Button type="submit" loading={saving}>
                  Book
                </Button>
              </div>
            )}
            {addError ? (
              <p role="alert" className="mt-2 text-xs text-red-600">
                {addError}
              </p>
            ) : null}
            {started ? (
              <p className="mt-2 text-xs text-ink-400">
                This session has started. New bookings can be settled straight away.
              </p>
            ) : (
              <p className="mt-2 text-xs text-ink-400">
                A booking becomes Booked while seats remain, otherwise Waitlisted. The earliest
                waitlisted member is promoted automatically when a booked seat is cancelled.
              </p>
            )}
          </form>

          {bookings.length === 0 ? (
            <EmptyState
              icon={CalendarCheck}
              title="No bookings yet"
              description="Book the first member above. Expired memberships are refused by the server."
            />
          ) : (
            <div className="overflow-x-auto rounded-lg border border-stone-200">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Status</th>
                    <th>Booked</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {bookings.map((booking) => {
                    const busy = actingId === booking.id;
                    return (
                      <tr key={booking.id} className="transition hover:bg-stone-50/70">
                        <td>
                          <p className="font-medium text-ink-900">{booking.member.name}</p>
                          <p className="text-xs text-ink-500">{booking.member.email}</p>
                        </td>
                        <td>
                          <Badge tone={BOOKING_STATUS_TONES[booking.status]}>
                            {BOOKING_STATUS_LABELS[booking.status]}
                          </Badge>
                        </td>
                        <td className="whitespace-nowrap text-xs text-ink-500">
                          {formatDateTime(booking.bookedAt)}
                        </td>
                        <td>
                          <div className="flex flex-wrap items-center justify-end gap-1">
                            {booking.status === 'BOOKED' && started ? (
                              <>
                                <Button
                                  variant="secondary"
                                  size="sm"
                                  loading={busy}
                                  onClick={() => handleSettle(booking, 'ATTENDED')}
                                  title="Mark attended"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  Attended
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  loading={busy}
                                  className="text-ink-500 hover:text-red-700"
                                  onClick={() => handleSettle(booking, 'NO_SHOW')}
                                  title="Mark no-show"
                                >
                                  <UserX className="h-3.5 w-3.5" />
                                  No-show
                                </Button>
                              </>
                            ) : null}

                            {booking.status === 'BOOKED' && !started ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                loading={busy}
                                className="text-ink-500 hover:text-red-700"
                                onClick={() => handleCancel(booking)}
                                title="Cancel booking"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Cancel
                              </Button>
                            ) : null}

                            {booking.status === 'WAITLISTED' ? (
                              <Button
                                variant="ghost"
                                size="sm"
                                loading={busy}
                                className="text-ink-500 hover:text-red-700"
                                onClick={() => handleCancel(booking)}
                                title="Cancel waitlist entry"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                Cancel
                              </Button>
                            ) : null}

                            {!ACTIVE_STATUSES.includes(booking.status) ? (
                              <span className="pr-2 text-xs text-ink-400">—</span>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </Modal>
  );
}

function Summary({ label, value }) {
  return (
    <div className="rounded-lg border border-stone-200 px-3 py-2">
      <p className="text-[10px] font-medium uppercase tracking-wide text-ink-400">{label}</p>
      <p className="mt-0.5 text-sm font-semibold text-ink-900">{value}</p>
    </div>
  );
}

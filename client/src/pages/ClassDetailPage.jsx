import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  Archive,
  ArrowLeft,
  CalendarCheck,
  CalendarDays,
  Clock,
  Download,
  Pencil,
  Plus,
  Repeat,
  RotateCcw,
  Trash2,
  Users,
} from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import { Card, CardHeader } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Badge from '../components/ui/Badge.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';
import { InlineLoader } from '../components/ui/Spinner.jsx';
import ClassFormModal from '../components/classes/ClassFormModal.jsx';
import SessionFormModal from '../components/sessions/SessionFormModal.jsx';
import RecurringScheduleModal from '../components/sessions/RecurringScheduleModal.jsx';
import CoInstructorModal from '../components/sessions/CoInstructorModal.jsx';
import SessionBookingsModal from '../components/bookings/SessionBookingsModal.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { getErrorMessage } from '../api/client.js';
import {
  archiveClass,
  fetchClass,
  restoreClass,
} from '../api/classes.js';
import {
  deleteSession,
  fetchAttendanceCsv,
  fetchSessions,
} from '../api/sessions.js';
import { fetchRooms } from '../api/rooms.js';
import { fetchUsers } from '../api/users.js';
import { downloadBlob } from '../lib/download.js';
import { formatDate } from '../lib/format.js';

function weekday(value) {
  if (!value) return '';
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    timeZone: 'UTC',
  }).format(new Date(value));
}

export default function ClassDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { notify } = useToast();

  const [classRow, setClassRow] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [instructors, setInstructors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [classFormOpen, setClassFormOpen] = useState(false);
  const [sessionFormOpen, setSessionFormOpen] = useState(false);
  const [sessionToEdit, setSessionToEdit] = useState(null);
  const [sessionToDelete, setSessionToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [bookingsForSession, setBookingsForSession] = useState(null);
  const [coInstructorsForSession, setCoInstructorsForSession] = useState(null);
  const [recurringOpen, setRecurringOpen] = useState(false);
  const [exportingId, setExportingId] = useState(null);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const [classData, sessionData, roomData, userData] = await Promise.all([
        fetchClass(id),
        fetchSessions({ classId: id }),
        fetchRooms(),
        fetchUsers(),
      ]);
      setClassRow(classData);
      setSessions(sessionData);
      setRooms(roomData);
      setInstructors(userData.filter((user) => user.role === 'INSTRUCTOR'));
    } catch (error) {
      setLoadError(getErrorMessage(error, 'Unable to load this class.'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    setLoading(true);
    load();
  }, [load]);

  const upcomingCount = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return sessions.filter((session) => session.date.slice(0, 10) >= today).length;
  }, [sessions]);

  function openSchedule() {
    setSessionToEdit(null);
    setSessionFormOpen(true);
  }

  function openEditSession(session) {
    setSessionToEdit(session);
    setSessionFormOpen(true);
  }

  function handleClassSaved(saved) {
    setClassRow(saved);
    setClassFormOpen(false);
    notify.success(`${saved.title} was updated.`);
  }

  function handleSessionSaved(saved, wasEditing) {
    setSessionFormOpen(false);
    notify.success(
      wasEditing
        ? `Session on ${formatDate(saved.date)} was updated.`
        : `Session scheduled for ${formatDate(saved.date)} at ${saved.startTime}.`,
    );
    load();
  }

  async function handleDeleteSession() {
    if (!sessionToDelete) return;
    setDeleting(true);
    try {
      await deleteSession(sessionToDelete.id);
      notify.success(`Session on ${formatDate(sessionToDelete.date)} was deleted.`);
      setSessionToDelete(null);
      await load();
    } catch (error) {
      notify.error(getErrorMessage(error, 'Unable to delete the session.'));
    } finally {
      setDeleting(false);
    }
  }

  async function handleExportAttendance(session) {
    setExportingId(session.id);
    try {
      const { blob, filename } = await fetchAttendanceCsv(session.id);
      downloadBlob(blob, filename);
      notify.success(
        `Attendance for ${formatDate(session.date)} at ${session.startTime} was exported.`,
      );
    } catch (error) {
      notify.error(getErrorMessage(error, 'Unable to export attendance.'));
    } finally {
      setExportingId(null);
    }
  }

  async function handleArchive() {
    setArchiving(true);
    try {
      const archived = await archiveClass(classRow.id);
      setClassRow(archived);
      setArchiveOpen(false);
      notify.success(`${archived.title} was archived.`);
    } catch (error) {
      notify.error(getErrorMessage(error, 'Unable to archive the class.'));
    } finally {
      setArchiving(false);
    }
  }

  async function handleRestore() {
    setRestoring(true);
    try {
      const restored = await restoreClass(classRow.id);
      setClassRow(restored);
      notify.success(`${restored.title} was restored.`);
    } catch (error) {
      notify.error(getErrorMessage(error, 'Unable to restore the class.'));
    } finally {
      setRestoring(false);
    }
  }

  if (loading) {
    return (
      <Card>
        <InlineLoader label="Loading class…" />
      </Card>
    );
  }

  if (loadError || !classRow) {
    return (
      <Card>
        <EmptyState
          icon={CalendarDays}
          title="Class unavailable"
          description={loadError || 'This class could not be found.'}
          action={
            <Button variant="secondary" onClick={() => navigate('/classes')}>
              Back to classes
            </Button>
          }
        />
      </Card>
    );
  }

  return (
    <div>
      <Link
        to="/classes"
        className="mb-4 inline-flex items-center gap-1.5 text-xs font-medium text-ink-500 transition hover:text-ink-800"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        All classes
      </Link>

      <PageHeader
        title={classRow.title}
        description={classRow.description}
        actions={
          <>
            <Button variant="secondary" onClick={() => setClassFormOpen(true)}>
              <Pencil className="h-4 w-4" />
              Edit class
            </Button>
            {classRow.archived ? (
              <Button onClick={handleRestore} loading={restoring}>
                <RotateCcw className="h-4 w-4" />
                Restore class
              </Button>
            ) : (
              <Button
                variant="ghost"
                className="text-ink-500 hover:text-red-700"
                onClick={() => setArchiveOpen(true)}
              >
                <Archive className="h-4 w-4" />
                Archive
              </Button>
            )}
          </>
        }
      />

      {classRow.archived ? (
        <div className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          This class is archived. Its {sessions.length} session
          {sessions.length === 1 ? '' : 's'} and bookings are kept, but new sessions cannot be
          scheduled until it is restored.
        </div>
      ) : null}

      <Card className="mb-5">
        <div className="grid grid-cols-2 divide-stone-200/80 sm:grid-cols-4 sm:divide-x">
          <div className="px-5 py-4">
            <p className="text-[11px] font-medium uppercase tracking-wide text-ink-400">
              Discipline
            </p>
            <p className="mt-1">
              <Badge tone="neutral">{classRow.discipline}</Badge>
            </p>
          </div>
          <div className="px-5 py-4">
            <p className="text-[11px] font-medium uppercase tracking-wide text-ink-400">
              Default duration
            </p>
            <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-ink-800">
              <Clock className="h-3.5 w-3.5 text-ink-400" />
              {classRow.defaultDuration} min
            </p>
          </div>
          <div className="px-5 py-4">
            <p className="text-[11px] font-medium uppercase tracking-wide text-ink-400">
              Default capacity
            </p>
            <p className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-ink-800">
              <Users className="h-3.5 w-3.5 text-ink-400" />
              {classRow.defaultCapacity} seats
            </p>
          </div>
          <div className="px-5 py-4">
            <p className="text-[11px] font-medium uppercase tracking-wide text-ink-400">
              Sessions
            </p>
            <p className="mt-1 text-sm font-medium text-ink-800">
              {sessions.length}{' '}
              {sessions.length > 0 ? (
                <span className="ml-1.5 text-xs font-normal text-ink-400">
                  {upcomingCount} upcoming
                </span>
              ) : null}
            </p>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Sessions"
          description="Scheduled occurrences of this class, oldest first."
          action={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                onClick={() => setRecurringOpen(true)}
                disabled={classRow.archived}
              >
                <Repeat className="h-4 w-4" />
                Generate schedule
              </Button>
              <Button onClick={openSchedule} disabled={classRow.archived}>
                <Plus className="h-4 w-4" />
                Schedule session
              </Button>
            </div>
          }
        />
        {sessions.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title="No sessions scheduled"
            description={
              classRow.archived
                ? 'Restore this class to schedule sessions again.'
                : 'Pick a date, time, room and instructor. Duration and capacity default to this class and can be overridden.'
            }
            action={
              classRow.archived ? undefined : (
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button variant="secondary" onClick={() => setRecurringOpen(true)}>
                    <Repeat className="h-4 w-4" />
                    Generate schedule
                  </Button>
                  <Button onClick={openSchedule}>
                    <Plus className="h-4 w-4" />
                    Schedule session
                  </Button>
                </div>
              )
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Start</th>
                  <th>Room</th>
                  <th>Instructor</th>
                  <th>Duration</th>
                  <th>Booked</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((session) => (
                  <tr key={session.id} className="transition hover:bg-stone-50/70">
                    <td>
                      <p className="font-medium text-ink-900">{formatDate(session.date)}</p>
                      <p className="text-xs text-ink-400">{weekday(session.date)}</p>
                    </td>
                    <td className="tabular-nums text-ink-600">{session.startTime}</td>
                    <td>{session.room.name}</td>
                    <td>
                      <p>{session.primaryInstructor.name}</p>
                      {session.coInstructors.length > 0 ? (
                        <p className="text-xs text-ink-400">
                          + {session.coInstructors.map((instructor) => instructor.name).join(', ')}
                        </p>
                      ) : null}
                    </td>
                    <td className="text-ink-600">{session.duration} min</td>
                    <td>
                      <span className="inline-flex items-center gap-2">
                        <span className="tabular-nums text-ink-600">
                          {session.bookedCount} / {session.capacity}
                        </span>
                        {session.bookedCount >= session.capacity ? (
                          <Badge tone="red">Full</Badge>
                        ) : null}
                      </span>
                    </td>
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setBookingsForSession(session.id)}
                          title="Manage bookings"
                        >
                          <CalendarCheck className="h-3.5 w-3.5" />
                          Bookings
                          {session.waitlistCount > 0 ? (
                            <span className="ml-1 rounded-full bg-amber-100 px-1.5 text-[10px] font-semibold text-amber-800">
                              {session.waitlistCount}
                            </span>
                          ) : null}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          loading={exportingId === session.id}
                          onClick={() => handleExportAttendance(session)}
                          title="Export attendance as CSV"
                        >
                          <Download className="h-3.5 w-3.5" />
                          CSV
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setCoInstructorsForSession(session.id)}
                          title="Manage co-instructors"
                        >
                          <Users className="h-3.5 w-3.5" />
                          Co-teach
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEditSession(session)}
                          title="Edit session"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-ink-500 hover:text-red-700"
                          onClick={() => setSessionToDelete(session)}
                          title="Delete session"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <p className="mt-3 text-xs text-ink-400">
        Sessions cannot overlap in the same room or with the same instructor. Deleting a session
        is refused once it has booking history; open Bookings to manage that history.
      </p>

      <ClassFormModal
        open={classFormOpen}
        onClose={() => setClassFormOpen(false)}
        onSaved={handleClassSaved}
        classToEdit={classRow}
      />

      <SessionFormModal
        open={sessionFormOpen}
        onClose={() => setSessionFormOpen(false)}
        onSaved={handleSessionSaved}
        classRow={classRow}
        sessionToEdit={sessionToEdit}
        rooms={rooms}
        instructors={instructors}
      />

      <RecurringScheduleModal
        open={recurringOpen}
        onClose={() => setRecurringOpen(false)}
        classRow={classRow}
        rooms={rooms}
        instructors={instructors}
        onGenerated={load}
      />

      <ConfirmDialog
        open={Boolean(sessionToDelete)}
        onClose={() => setSessionToDelete(null)}
        onConfirm={handleDeleteSession}
        loading={deleting}
        title="Delete this session?"
        description={
          sessionToDelete
            ? `The session on ${formatDate(sessionToDelete.date)} at ${sessionToDelete.startTime} in ${sessionToDelete.room.name} will be removed. This cannot be undone, and sessions with booking history cannot be deleted.`
            : ''
        }
        confirmLabel="Delete session"
      />

      <SessionBookingsModal
        open={Boolean(bookingsForSession)}
        onClose={() => setBookingsForSession(null)}
        sessionId={bookingsForSession}
        onChanged={load}
      />

      <CoInstructorModal
        open={Boolean(coInstructorsForSession)}
        onClose={() => setCoInstructorsForSession(null)}
        session={sessions.find((session) => session.id === coInstructorsForSession)}
        instructors={instructors}
        onChanged={load}
      />

      <ConfirmDialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        onConfirm={handleArchive}
        loading={archiving}
        title="Archive this class?"
        description={`${classRow.title} will be hidden from the default class list. Its ${sessions.length} session(s) and all bookings are kept, and you can restore it any time.`}
        confirmLabel="Archive class"
      />
    </div>
  );
}

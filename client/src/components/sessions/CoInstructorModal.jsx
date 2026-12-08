import { useEffect, useMemo, useState } from 'react';
import { UserPlus, Users, X } from 'lucide-react';
import Modal from '../ui/Modal.jsx';
import Button from '../ui/Button.jsx';
import Select from '../ui/Select.jsx';
import Badge from '../ui/Badge.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { getErrorMessage } from '../../api/client.js';
import {
  addCoInstructor,
  removeCoInstructor,
} from '../../api/sessions.js';
import { formatDate } from '../../lib/format.js';

export default function CoInstructorModal({
  open,
  onClose,
  session,
  instructors,
  onChanged,
}) {
  const { notify } = useToast();
  const [current, setCurrent] = useState(session);
  const [selectedId, setSelectedId] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setCurrent(session);
    setSelectedId('');
    setError('');
  }, [open, session]);

  const coIds = useMemo(
    () => new Set((current?.coInstructors ?? []).map((row) => row.id)),
    [current],
  );

  const candidates = useMemo(
    () =>
      instructors.filter(
        (instructor) =>
          instructor.role === 'INSTRUCTOR' &&
          instructor.id !== current?.primaryInstructorId &&
          !coIds.has(instructor.id),
      ),
    [instructors, current, coIds],
  );

  async function handleAdd(event) {
    event.preventDefault();
    setError('');
    if (!selectedId) {
      setError('Choose an instructor to add.');
      return;
    }

    setBusy(true);
    try {
      const updated = await addCoInstructor(current.id, selectedId);
      const added = updated.coInstructors.find((row) => row.id === selectedId);
      setCurrent(updated);
      setSelectedId('');
      notify.success(`${added?.name ?? 'Instructor'} was added as a co-instructor.`);
      onChanged?.(updated);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to add the co-instructor.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove(instructor) {
    setError('');
    setBusy(true);
    try {
      const updated = await removeCoInstructor(current.id, instructor.id);
      setCurrent(updated);
      notify.success(`${instructor.name} was removed from this session.`);
      onChanged?.(updated);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to remove the co-instructor.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Session instructors"
      description={
        current
          ? `${current.class.title} · ${formatDate(current.date)} at ${current.startTime}`
          : undefined
      }
      footer={
        <Button variant="secondary" onClick={onClose}>
          Close
        </Button>
      }
    >
      {current ? (
        <div className="space-y-4">
          {error ? (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {error}
            </div>
          ) : null}

          <div className="rounded-lg border border-stone-200 bg-stone-50/70 p-3">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-ink-600">
              <Users className="h-3.5 w-3.5 text-ink-400" />
              Primary instructor
            </p>
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium text-ink-900">
                  {current.primaryInstructor.name}
                </p>
                <p className="text-xs text-ink-500">
                  {current.primaryInstructor.email}
                </p>
              </div>
              <Badge tone="brand">Primary</Badge>
            </div>
          </div>

          <div>
            <p className="mb-2 text-xs font-medium text-ink-600">
              Co-instructors
            </p>
            {current.coInstructors.length === 0 ? (
              <p className="rounded-lg border border-dashed border-stone-300 px-3 py-4 text-center text-sm text-ink-500">
                No co-instructors yet. Add another instructor below.
              </p>
            ) : (
              <ul className="divide-y divide-stone-200 rounded-lg border border-stone-200">
                {current.coInstructors.map((instructor) => (
                  <li
                    key={instructor.id}
                    className="flex items-center justify-between gap-3 px-3 py-2.5"
                  >
                    <div>
                      <p className="text-sm font-medium text-ink-900">
                        {instructor.name}
                      </p>
                      <p className="text-xs text-ink-500">{instructor.email}</p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-ink-500 hover:text-red-700"
                      onClick={() => handleRemove(instructor)}
                      disabled={busy}
                      title={`Remove ${instructor.name}`}
                    >
                      <X className="h-3.5 w-3.5" />
                      Remove
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <form
            onSubmit={handleAdd}
            className="rounded-lg border border-stone-200 p-3"
          >
            <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-ink-600">
              <UserPlus className="h-3.5 w-3.5 text-ink-400" />
              Add a co-instructor
            </p>
            {candidates.length === 0 ? (
              <p className="text-sm text-ink-500">
                Every other instructor is already on this session.
              </p>
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row">
                <Select
                  aria-label="Instructor to add"
                  className="flex-1"
                  value={selectedId}
                  onChange={(event) => setSelectedId(event.target.value)}
                  disabled={busy}
                >
                  <option value="" disabled>
                    Select an instructor
                  </option>
                  {candidates.map((instructor) => (
                    <option key={instructor.id} value={instructor.id}>
                      {instructor.name}
                    </option>
                  ))}
                </Select>
                <Button type="submit" loading={busy}>
                  Add
                </Button>
              </div>
            )}
            <p className="mt-2 text-xs text-ink-400">
              Co-instructors can see this session in their own timetable but cannot
              edit it or manage bookings.
            </p>
          </form>
        </div>
      ) : null}
    </Modal>
  );
}

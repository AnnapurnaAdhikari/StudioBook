import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Repeat,
} from 'lucide-react';
import Modal from '../ui/Modal.jsx';
import Input from '../ui/Input.jsx';
import Select from '../ui/Select.jsx';
import Button from '../ui/Button.jsx';
import Badge from '../ui/Badge.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { getErrorMessage } from '../../api/client.js';
import { generateRecurringSessions } from '../../api/sessions.js';
import { formatDate } from '../../lib/format.js';

const WEEKDAYS = [
  { value: 1, label: 'Mon' },
  { value: 2, label: 'Tue' },
  { value: 3, label: 'Wed' },
  { value: 4, label: 'Thu' },
  { value: 5, label: 'Fri' },
  { value: 6, label: 'Sat' },
  { value: 0, label: 'Sun' },
];

const REASON_LABELS = {
  SCHEDULE_CONFLICT: 'Room or instructor clash',
  DUPLICATE: 'Already scheduled',
};

function isoDate(date) {
  return date.toISOString().slice(0, 10);
}

function addDays(date, days) {
  return new Date(date.getTime() + days * 86_400_000);
}

function todayISO() {
  const now = new Date();
  return isoDate(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())));
}

function buildDefaults(rooms, instructors) {
  const start = todayISO();
  const weekday = new Date(`${start}T00:00:00.000Z`).getUTCDay();
  return {
    startDate: start,
    endDate: isoDate(addDays(new Date(`${start}T00:00:00.000Z`), 56)),
    weekdays: [weekday],
    startTime: '09:00',
    roomId: rooms[0]?.id ?? '',
    primaryInstructorId: instructors[0]?.id ?? '',
    duration: '',
    capacity: '',
  };
}

export default function RecurringScheduleModal({
  open,
  onClose,
  classRow,
  rooms,
  instructors,
  onGenerated,
}) {
  const { notify } = useToast();
  const [form, setForm] = useState(() => buildDefaults(rooms, instructors));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);

  // Reset when the dialog opens, not when the parent reloads sessions after a
  // successful generation. Including the room/instructor arrays in the
  // dependency list would clear the report the moment the parent refreshed.
  useEffect(() => {
    if (!open) return;
    setForm(buildDefaults(rooms, instructors));
    setError('');
    setResult(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, classRow?.id]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function toggleWeekday(value) {
    setForm((current) => {
      const selected = current.weekdays.includes(value)
        ? current.weekdays.filter((day) => day !== value)
        : [...current.weekdays, value];
      return { ...current, weekdays: selected };
    });
  }

  // Quick summary of how many dates the current filters cover, shown before
  // submitting so staff do not accidentally create a year of sessions.
  const previewCount = useMemo(() => {
    if (!form.startDate || !form.endDate || form.weekdays.length === 0) return 0;
    const start = new Date(`${form.startDate}T00:00:00.000Z`);
    const end = new Date(`${form.endDate}T00:00:00.000Z`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end < start) {
      return 0;
    }
    let count = 0;
    for (let date = start; date <= end; date = addDays(date, 1)) {
      if (form.weekdays.includes(date.getUTCDay())) count += 1;
    }
    return count;
  }, [form.startDate, form.endDate, form.weekdays]);

  const missingSetup = rooms.length === 0 || instructors.length === 0;

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (!form.startDate || !form.endDate) {
      setError('Choose a start and end date.');
      return;
    }
    if (form.weekdays.length === 0) {
      setError('Choose at least one weekday to repeat on.');
      return;
    }
    if (form.endDate < form.startDate) {
      setError('End date must be on or after the start date.');
      return;
    }
    if (!form.startTime) {
      setError('Choose a start time.');
      return;
    }
    if (!form.roomId || !form.primaryInstructorId) {
      setError('Choose a room and a primary instructor.');
      return;
    }

    const payload = {
      classId: classRow.id,
      startDate: form.startDate,
      endDate: form.endDate,
      weekdays: [...form.weekdays].sort((a, b) => a - b),
      startTime: form.startTime,
      roomId: form.roomId,
      primaryInstructorId: form.primaryInstructorId,
    };

    if (form.duration !== '') {
      const duration = Number(form.duration);
      if (!Number.isInteger(duration) || duration < 5 || duration > 480) {
        setError('Duration must be a whole number between 5 and 480 minutes.');
        return;
      }
      payload.duration = duration;
    }
    if (form.capacity !== '') {
      const capacity = Number(form.capacity);
      if (!Number.isInteger(capacity) || capacity < 1 || capacity > 1000) {
        setError('Capacity must be a whole number between 1 and 1000 seats.');
        return;
      }
      payload.capacity = capacity;
    }

    setSaving(true);
    try {
      const data = await generateRecurringSessions(payload);
      setResult(data);
      if (data.summary.createdCount > 0) {
        notify.success(
          `${data.summary.createdCount} session${
            data.summary.createdCount === 1 ? '' : 's'
          } added to ${classRow.title}.`,
        );
      } else {
        notify.info('No sessions were created. See the report for why.');
      }
      onGenerated?.();
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to generate the schedule.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title="Generate a recurring schedule"
      description={classRow ? classRow.title : undefined}
      footer={
        result ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              Close
            </Button>
            <Button onClick={() => setResult(null)}>Generate another</Button>
          </>
        ) : (
          <>
            <Button variant="secondary" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="recurring-form"
              loading={saving}
              disabled={missingSetup || previewCount === 0}
            >
              <Repeat className="h-4 w-4" />
              Generate {previewCount > 0 ? `${previewCount} ` : ''}session
              {previewCount === 1 ? '' : 's'}
            </Button>
          </>
        )
      }
    >
      {result ? (
        <GenerationResult result={result} />
      ) : (
        <form id="recurring-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
          {error ? (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {error}
            </div>
          ) : null}

          {missingSetup ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-800">
              {rooms.length === 0 ? (
                <p>
                  No rooms exist yet.{' '}
                  <Link to="/rooms" className="font-medium underline">
                    Add a room
                  </Link>{' '}
                  before generating sessions.
                </p>
              ) : null}
              {instructors.length === 0 ? (
                <p>
                  No instructor accounts exist yet.{' '}
                  <Link to="/team" className="font-medium underline">
                    Create an instructor
                  </Link>{' '}
                  before generating sessions.
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="First date"
              type="date"
              value={form.startDate}
              onChange={(event) => update('startDate', event.target.value)}
              required
            />
            <Input
              label="Last date"
              type="date"
              value={form.endDate}
              onChange={(event) => update('endDate', event.target.value)}
              required
            />
          </div>

          <fieldset>
            <legend className="field-label">Repeat on</legend>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((day) => {
                const checked = form.weekdays.includes(day.value);
                return (
                  <label
                    key={day.value}
                    className={`inline-flex cursor-pointer items-center justify-center rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                      checked
                        ? 'border-brand-500 bg-brand-50 text-brand-700'
                        : 'border-stone-300 bg-white text-ink-600 hover:bg-stone-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={checked}
                      onChange={() => toggleWeekday(day.value)}
                    />
                    {day.label}
                  </label>
                );
              })}
            </div>
            <p className="field-hint">
              One session is created for each selected weekday between the two dates.
            </p>
          </fieldset>

          <Input
            label="Start time"
            type="time"
            step="300"
            value={form.startTime}
            onChange={(event) => update('startTime', event.target.value)}
            required
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Select
              label="Room"
              value={form.roomId}
              onChange={(event) => update('roomId', event.target.value)}
              required
            >
              <option value="" disabled>
                Select a room
              </option>
              {rooms.map((room) => (
                <option key={room.id} value={room.id}>
                  {room.name}
                </option>
              ))}
            </Select>

            <Select
              label="Primary instructor"
              value={form.primaryInstructorId}
              onChange={(event) => update('primaryInstructorId', event.target.value)}
              required
            >
              <option value="" disabled>
                Select an instructor
              </option>
              {instructors.map((instructor) => (
                <option key={instructor.id} value={instructor.id}>
                  {instructor.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="Duration"
              type="number"
              min="5"
              max="480"
              step="1"
              placeholder={classRow ? String(classRow.defaultDuration) : ''}
              value={form.duration}
              onChange={(event) => update('duration', event.target.value)}
              hint={
                classRow
                  ? `Blank uses the class default (${classRow.defaultDuration} min)`
                  : 'Minutes'
              }
            />
            <Input
              label="Capacity"
              type="number"
              min="1"
              max="1000"
              step="1"
              placeholder={classRow ? String(classRow.defaultCapacity) : ''}
              value={form.capacity}
              onChange={(event) => update('capacity', event.target.value)}
              hint={
                classRow
                  ? `Blank uses the class default (${classRow.defaultCapacity} seats)`
                  : 'Seats'
              }
            />
          </div>

          <div className="rounded-lg border border-stone-200 bg-stone-50/70 px-3.5 py-2.5 text-xs leading-5 text-ink-500">
            <p className="inline-flex items-center gap-1.5 font-medium text-ink-700">
              <CalendarDays className="h-3.5 w-3.5 text-ink-400" />
              {previewCount > 0
                ? `${previewCount} date${previewCount === 1 ? '' : 's'} match this pattern.`
                : 'No dates match this pattern yet.'}
            </p>
            <p className="mt-1">
              A date is skipped when the room or instructor is already booked in an
              overlapping window, or when the class already has a session at that time.
              The report lists every skip separately.
            </p>
          </div>
        </form>
      )}
    </Modal>
  );
}

function GenerationResult({ result }) {
  const { created, skipped, summary } = result;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wide text-emerald-700">
            Created
          </p>
          <p className="mt-1 text-2xl font-semibold text-emerald-800">
            {summary.createdCount}
          </p>
        </div>
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-3">
          <p className="text-[11px] font-medium uppercase tracking-wide text-amber-800">
            Skipped
          </p>
          <p className="mt-1 text-2xl font-semibold text-amber-900">
            {summary.skippedCount}
          </p>
        </div>
      </div>

      {created.length > 0 ? (
        <section>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink-900">
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            Sessions created
          </h3>
          <ul className="mt-2 max-h-48 space-y-1 overflow-y-auto rounded-lg border border-stone-200 p-2">
            {created.map((session) => (
              <li
                key={session.id}
                className="flex items-center justify-between gap-3 rounded px-1.5 py-1 text-sm"
              >
                <span className="text-ink-700">{formatDate(session.date)}</span>
                <span className="text-xs text-ink-400">
                  {session.startTime} · {session.room.name}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {skipped.length > 0 ? (
        <section>
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-ink-900">
            <AlertTriangle className="h-4 w-4 text-amber-600" />
            Sessions skipped
          </h3>
          <ul className="mt-2 max-h-56 space-y-2 overflow-y-auto rounded-lg border border-stone-200 p-2">
            {skipped.map((entry) => (
              <li
                key={`${entry.date}-${entry.startTime}`}
                className="rounded-lg border border-stone-200/80 px-3 py-2"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium text-ink-800">
                    {formatDate(entry.date)}
                  </span>
                  <span className="text-xs text-ink-400">{entry.startTime}</span>
                  <Badge tone={entry.reason === 'DUPLICATE' ? 'neutral' : 'amber'}>
                    {REASON_LABELS[entry.reason] ?? entry.reason}
                  </Badge>
                </div>
                <p className="mt-1 text-xs leading-5 text-ink-500">{entry.message}</p>
                {entry.conflicts.length > 0 ? (
                  <ul className="mt-1 space-y-0.5 text-xs leading-5 text-ink-500">
                    {entry.conflicts.map((conflict, index) => (
                      <li key={`${conflict.sessionId}-${conflict.type}-${index}`}>
                        {conflict.type === 'ROOM' ? 'Room' : 'Instructor'}:{' '}
                        {conflict.message}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {summary.createdCount === 0 && summary.skippedCount === 0 ? (
        <p className="text-sm text-ink-500">
          No dates matched the pattern. Choose different weekdays or a wider date range.
        </p>
      ) : null}
    </div>
  );
}

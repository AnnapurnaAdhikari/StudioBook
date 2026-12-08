import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Modal from '../ui/Modal.jsx';
import Input from '../ui/Input.jsx';
import Select from '../ui/Select.jsx';
import Button from '../ui/Button.jsx';
import { getErrorMessage } from '../../api/client.js';
import { createSession, updateSession } from '../../api/sessions.js';

function todayISO() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

const emptyForm = {
  date: todayISO(),
  startTime: '09:00',
  roomId: '',
  primaryInstructorId: '',
  duration: '',
  capacity: '',
};

export default function SessionFormModal({
  open,
  onClose,
  onSaved,
  classRow,
  sessionToEdit,
  rooms,
  instructors,
}) {
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const isEditing = Boolean(sessionToEdit);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (sessionToEdit) {
      setForm({
        date: sessionToEdit.date.slice(0, 10),
        startTime: sessionToEdit.startTime,
        roomId: sessionToEdit.roomId,
        primaryInstructorId: sessionToEdit.primaryInstructorId,
        duration: String(sessionToEdit.duration),
        capacity: String(sessionToEdit.capacity),
      });
    } else {
      setForm({
        ...emptyForm,
        roomId: rooms[0]?.id ?? '',
        primaryInstructorId: instructors[0]?.id ?? '',
      });
    }
  }, [open, sessionToEdit, rooms, instructors]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  const missingSetup = rooms.length === 0 || instructors.length === 0;

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    if (!form.date || !form.startTime) {
      setError('Choose a date and a start time.');
      return;
    }
    if (!form.roomId) {
      setError('Choose a room for this session.');
      return;
    }
    if (!form.primaryInstructorId) {
      setError('Choose a primary instructor.');
      return;
    }

    const payload = {
      date: form.date,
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
      const saved = isEditing
        ? await updateSession(sessionToEdit.id, payload)
        : await createSession({ ...payload, classId: classRow.id });
      onSaved(saved, isEditing);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to save the session.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit session' : 'Schedule a session'}
      description={classRow ? classRow.title : undefined}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button
            type="submit"
            form="session-form"
            loading={saving}
            disabled={missingSetup}
          >
            {isEditing ? 'Save changes' : 'Schedule session'}
          </Button>
        </>
      }
    >
      <form id="session-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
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
                No rooms exist yet. <Link to="/rooms" className="font-medium underline">Add a room</Link>{' '}
                before scheduling a session.
              </p>
            ) : null}
            {instructors.length === 0 ? (
              <p>
                No instructor accounts exist yet.{' '}
                <Link to="/team" className="font-medium underline">Create an instructor</Link>{' '}
                before scheduling a session.
              </p>
            ) : null}
          </div>
        ) : null}

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Date"
            type="date"
            value={form.date}
            onChange={(event) => update('date', event.target.value)}
            required
          />
          <Input
            label="Start time"
            type="time"
            step="300"
            value={form.startTime}
            onChange={(event) => update('startTime', event.target.value)}
            required
          />
        </div>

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

        <p className="text-xs leading-5 text-ink-400">
          Sessions cannot overlap in the same room or with the same instructor. Times are studio
          wall-clock time.
        </p>
      </form>
    </Modal>
  );
}

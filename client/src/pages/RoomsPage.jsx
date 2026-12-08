import { useCallback, useEffect, useState } from 'react';
import { DoorOpen, Plus } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import { Card } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Modal from '../components/ui/Modal.jsx';
import Input from '../components/ui/Input.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import { InlineLoader } from '../components/ui/Spinner.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { getErrorMessage } from '../api/client.js';
import { createRoom, fetchRooms } from '../api/rooms.js';
import { formatDate } from '../lib/format.js';

export default function RoomsPage() {
  const { notify } = useToast();
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const loadRooms = useCallback(async () => {
    setLoadError('');
    try {
      setRooms(await fetchRooms());
    } catch (error) {
      setLoadError(getErrorMessage(error, 'Unable to load rooms.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRooms();
  }, [loadRooms]);

  function openForm() {
    setName('');
    setFormError('');
    setFormOpen(true);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setFormError('');
    const trimmed = name.trim();
    if (!trimmed) {
      setFormError('Enter a room name.');
      return;
    }

    setSaving(true);
    try {
      const room = await createRoom({ name: trimmed });
      notify.success(`${room.name} was added.`);
      setFormOpen(false);
      await loadRooms();
    } catch (error) {
      setFormError(getErrorMessage(error, 'Unable to create the room.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Rooms"
        description="Spaces available when scheduling sessions. Rooms are shared by every class."
        actions={
          <Button onClick={openForm}>
            <Plus className="h-4 w-4" />
            New room
          </Button>
        }
      />

      <Card>
        {loading ? (
          <InlineLoader label="Loading rooms…" />
        ) : loadError ? (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <p className="text-sm text-red-600">{loadError}</p>
            <Button variant="secondary" size="sm" onClick={loadRooms}>
              Try again
            </Button>
          </div>
        ) : rooms.length === 0 ? (
          <EmptyState
            icon={DoorOpen}
            title="No rooms yet"
            description="Add the studio spaces you schedule sessions in."
            action={
              <Button onClick={openForm}>
                <Plus className="h-4 w-4" />
                New room
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Room</th>
                  <th>Added</th>
                </tr>
              </thead>
              <tbody>
                {rooms.map((room) => (
                  <tr key={room.id} className="transition hover:bg-stone-50/70">
                    <td className="font-medium text-ink-900">{room.name}</td>
                    <td className="text-ink-500">{formatDate(room.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title="New room"
        description="Give the space the name your team uses."
        footer={
          <>
            <Button variant="secondary" onClick={() => setFormOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="room-form" loading={saving}>
              Create room
            </Button>
          </>
        }
      >
        <form id="room-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
          {formError ? (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {formError}
            </div>
          ) : null}
          <Input
            label="Room name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="e.g. Studio C"
            maxLength={60}
            autoFocus
            required
          />
        </form>
      </Modal>
    </div>
  );
}

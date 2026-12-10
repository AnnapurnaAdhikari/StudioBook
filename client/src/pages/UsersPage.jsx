import { useCallback, useEffect, useState } from 'react';
import { Plus, Users } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import { Card } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Badge from '../components/ui/Badge.jsx';
import Modal from '../components/ui/Modal.jsx';
import Input from '../components/ui/Input.jsx';
import Select from '../components/ui/Select.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import { InlineLoader } from '../components/ui/Spinner.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { getErrorMessage } from '../api/client.js';
import { createUser, fetchUsers } from '../api/users.js';
import { formatDate, initials, roleLabel, ROLE_BADGE_TONES } from '../lib/format.js';

const emptyForm = { name: '', email: '', password: '', role: 'INSTRUCTOR' };

export default function UsersPage() {
  const { notify } = useToast();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadUsers = useCallback(async () => {
    setLoadError('');
    try {
      const data = await fetchUsers();
      setUsers(data);
    } catch (error) {
      setLoadError(getErrorMessage(error, 'Unable to load team accounts.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  function openModal() {
    setForm(emptyForm);
    setFormError('');
    setModalOpen(true);
  }

  async function handleCreate(event) {
    event.preventDefault();
    setFormError('');

    if (form.password.length < 8) {
      setFormError('Password must be at least 8 characters.');
      return;
    }

    setSaving(true);
    try {
      const user = await createUser(form);
      notify.success(`${user.name} can now sign in as ${roleLabel(user.role).toLowerCase()}.`);
      setModalOpen(false);
      await loadUsers();
    } catch (error) {
      setFormError(getErrorMessage(error, 'Unable to create the account.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Team & accounts"
        description="Studio staff and instructor accounts. Instructors can self-register; new staff accounts are created here."
        actions={
          <Button onClick={openModal}>
            <Plus className="h-4 w-4" />
            New account
          </Button>
        }
      />

      <Card>
        {loading ? (
          <InlineLoader label="Loading accounts…" />
        ) : loadError ? (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <p className="text-sm text-red-600">{loadError}</p>
            <Button variant="secondary" size="sm" onClick={loadUsers}>
              Try again
            </Button>
          </div>
        ) : users.length === 0 ? (
          <EmptyState
            icon={Users}
            title="No accounts yet"
            description="Create the first staff or instructor account to get started."
            action={<Button onClick={openModal}>New account</Button>}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Created</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user.id} className="transition hover:bg-stone-50/70">
                    <td>
                      <div className="flex items-center gap-2.5">
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-stone-100 text-[11px] font-semibold text-ink-600">
                          {initials(user.name)}
                        </span>
                        <span className="font-medium text-ink-900">{user.name}</span>
                      </div>
                    </td>
                    <td className="text-ink-500">{user.email}</td>
                    <td>
                      <Badge tone={ROLE_BADGE_TONES[user.role]}>{roleLabel(user.role)}</Badge>
                    </td>
                    <td className="text-ink-500">{formatDate(user.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="New account"
        description="Create a studio staff or instructor login."
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" form="create-account-form" loading={saving}>
              Create account
            </Button>
          </>
        }
      >
        <form id="create-account-form" onSubmit={handleCreate} className="space-y-4" noValidate>
          {formError ? (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
            >
              {formError}
            </div>
          ) : null}

          <Input
            label="Full name"
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
            placeholder="e.g. Jordan Blake"
            required
          />
          <Input
            label="Email address"
            type="email"
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
            placeholder="name@studio.test"
            required
          />
          <Input
            label="Temporary password"
            type="password"
            value={form.password}
            onChange={(event) => setForm({ ...form, password: event.target.value })}
            hint="At least 8 characters. Share it with the new account holder securely."
            autoComplete="new-password"
            required
          />
          <Select
            label="Role"
            value={form.role}
            onChange={(event) => setForm({ ...form, role: event.target.value })}
          >
            <option value="INSTRUCTOR">Instructor</option>
            <option value="STAFF">Studio staff</option>
          </Select>
        </form>
      </Modal>
    </div>
  );
}

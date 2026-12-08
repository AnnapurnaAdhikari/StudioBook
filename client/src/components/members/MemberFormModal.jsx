import { useEffect, useState } from 'react';
import Modal from '../ui/Modal.jsx';
import Input from '../ui/Input.jsx';
import Button from '../ui/Button.jsx';
import { getErrorMessage } from '../../api/client.js';
import { createMember, updateMember } from '../../api/members.js';

function defaultExpiry() {
  const date = new Date();
  date.setFullYear(date.getFullYear() + 1);
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export default function MemberFormModal({ open, onClose, onSaved, memberToEdit }) {
  const [form, setForm] = useState({
    name: '',
    email: '',
    membershipExpiry: defaultExpiry(),
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const isEditing = Boolean(memberToEdit);

  useEffect(() => {
    if (!open) return;
    setError('');
    setForm(
      memberToEdit
        ? {
            name: memberToEdit.name,
            email: memberToEdit.email,
            membershipExpiry: memberToEdit.membershipExpiry.slice(0, 10),
          }
        : { name: '', email: '', membershipExpiry: defaultExpiry() },
    );
  }, [open, memberToEdit]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const payload = {
      name: form.name.trim(),
      email: form.email.trim(),
      membershipExpiry: form.membershipExpiry,
    };

    if (!payload.name) {
      setError('Enter the member’s name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (!payload.membershipExpiry) {
      setError('Choose the membership expiry date.');
      return;
    }

    setSaving(true);
    try {
      const saved = isEditing
        ? await updateMember(memberToEdit.id, payload)
        : await createMember(payload);
      onSaved(saved, isEditing);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to save the member.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit member' : 'New member'}
      description={
        isEditing
          ? 'Update contact details or extend the membership.'
          : 'Members can book sessions until their membership expiry date has passed.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="member-form" loading={saving}>
            {isEditing ? 'Save changes' : 'Create member'}
          </Button>
        </>
      }
    >
      <form id="member-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
          >
            {error}
          </div>
        ) : null}

        <Input
          label="Name"
          value={form.name}
          onChange={(event) => update('name', event.target.value)}
          placeholder="e.g. Priya Shah"
          maxLength={120}
          required
        />

        <Input
          label="Email"
          type="email"
          value={form.email}
          onChange={(event) => update('email', event.target.value)}
          placeholder="member@example.com"
          maxLength={254}
          required
        />

        <Input
          label="Membership expiry"
          type="date"
          value={form.membershipExpiry}
          onChange={(event) => update('membershipExpiry', event.target.value)}
          hint="The membership is valid through this date. New bookings are blocked afterwards."
          required
        />
      </form>
    </Modal>
  );
}

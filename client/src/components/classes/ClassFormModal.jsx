import { useEffect, useState } from 'react';
import Modal from '../ui/Modal.jsx';
import Input from '../ui/Input.jsx';
import Textarea from '../ui/Textarea.jsx';
import Button from '../ui/Button.jsx';
import { getErrorMessage } from '../../api/client.js';
import { createClass, updateClass } from '../../api/classes.js';

const emptyForm = {
  title: '',
  description: '',
  discipline: '',
  defaultDuration: '60',
  defaultCapacity: '12',
};

export default function ClassFormModal({ open, onClose, onSaved, classToEdit }) {
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const isEditing = Boolean(classToEdit);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (classToEdit) {
      setForm({
        title: classToEdit.title,
        description: classToEdit.description,
        discipline: classToEdit.discipline,
        defaultDuration: String(classToEdit.defaultDuration),
        defaultCapacity: String(classToEdit.defaultCapacity),
      });
    } else {
      setForm(emptyForm);
    }
  }, [open, classToEdit]);

  function update(field, value) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      discipline: form.discipline.trim(),
      defaultDuration: Number(form.defaultDuration),
      defaultCapacity: Number(form.defaultCapacity),
    };

    if (!payload.title || !payload.description || !payload.discipline) {
      setError('Title, description and discipline are required.');
      return;
    }
    if (!Number.isInteger(payload.defaultDuration) || payload.defaultDuration < 5) {
      setError('Default duration must be a whole number of at least 5 minutes.');
      return;
    }
    if (!Number.isInteger(payload.defaultCapacity) || payload.defaultCapacity < 1) {
      setError('Default capacity must be a whole number of at least 1.');
      return;
    }

    setSaving(true);
    try {
      const saved = isEditing
        ? await updateClass(classToEdit.id, payload)
        : await createClass(payload);
      onSaved(saved, isEditing);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to save the class.'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isEditing ? 'Edit class' : 'New class'}
      description={
        isEditing
          ? 'Update the default settings used when scheduling this class.'
          : 'Create a class template. Sessions are scheduled from it later.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="submit" form="class-form" loading={saving}>
            {isEditing ? 'Save changes' : 'Create class'}
          </Button>
        </>
      }
    >
      <form id="class-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
        {error ? (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
          >
            {error}
          </div>
        ) : null}

        <Input
          label="Title"
          value={form.title}
          onChange={(event) => update('title', event.target.value)}
          placeholder="e.g. Morning Ballet"
          maxLength={120}
          required
        />

        <Input
          label="Discipline"
          value={form.discipline}
          onChange={(event) => update('discipline', event.target.value)}
          placeholder="e.g. Ballet, Pilates, Contemporary"
          maxLength={80}
          required
        />

        <Textarea
          label="Description"
          value={form.description}
          onChange={(event) => update('description', event.target.value)}
          placeholder="What the class covers and who it is for."
          rows={3}
          maxLength={2000}
          required
        />

        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Default duration"
            type="number"
            min="5"
            max="480"
            step="1"
            value={form.defaultDuration}
            onChange={(event) => update('defaultDuration', event.target.value)}
            hint="Minutes"
            required
          />
          <Input
            label="Default capacity"
            type="number"
            min="1"
            max="1000"
            step="1"
            value={form.defaultCapacity}
            onChange={(event) => update('defaultCapacity', event.target.value)}
            hint="Seats"
            required
          />
        </div>
        <p className="text-xs leading-5 text-ink-400">
          Sessions can override both the duration and capacity when they are scheduled.
        </p>
      </form>
    </Modal>
  );
}

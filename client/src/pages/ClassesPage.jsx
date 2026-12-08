import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive,
  BookOpen,
  Clock,
  Pencil,
  Plus,
  RotateCcw,
  Users,
} from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import { Card } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Badge from '../components/ui/Badge.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';
import { InlineLoader } from '../components/ui/Spinner.jsx';
import ClassFormModal from '../components/classes/ClassFormModal.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { getErrorMessage } from '../api/client.js';
import { archiveClass, fetchClasses, restoreClass } from '../api/classes.js';
import { formatDate } from '../lib/format.js';

const filters = [
  { value: 'active', label: 'Active' },
  { value: 'archived', label: 'Archived' },
  { value: 'all', label: 'All' },
];

function durationLabel(minutes) {
  return `${minutes} min`;
}

export default function ClassesPage() {
  const { notify } = useToast();
  const [status, setStatus] = useState('active');
  const [classes, setClasses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [classToEdit, setClassToEdit] = useState(null);
  const [classToArchive, setClassToArchive] = useState(null);
  const [archiving, setArchiving] = useState(false);
  const [restoringId, setRestoringId] = useState(null);

  const emptyCopy = useMemo(() => {
    if (status === 'archived') {
      return {
        title: 'No archived classes',
        description: 'Classes you archive will appear here, with their history intact.',
      };
    }
    if (status === 'all') {
      return {
        title: 'No classes yet',
        description: 'Create your first class to start building the weekly schedule.',
      };
    }
    return {
      title: 'No active classes',
      description:
        'Create a class to set its default duration and capacity before scheduling sessions.',
    };
  }, [status]);

  const loadClasses = useCallback(async () => {
    setLoadError('');
    try {
      const data = await fetchClasses(status);
      setClasses(data);
    } catch (error) {
      setLoadError(getErrorMessage(error, 'Unable to load classes.'));
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    setLoading(true);
    loadClasses();
  }, [loadClasses]);

  function openCreate() {
    setClassToEdit(null);
    setFormOpen(true);
  }

  function openEdit(classRow) {
    setClassToEdit(classRow);
    setFormOpen(true);
  }

  async function handleSaved(saved, wasEditing) {
    setFormOpen(false);
    notify.success(wasEditing ? `${saved.title} was updated.` : `${saved.title} was created.`);
    if (!wasEditing && status !== 'active' && status !== 'all') {
      setStatus('active');
    } else {
      await loadClasses();
    }
  }

  async function handleArchive() {
    if (!classToArchive) return;
    setArchiving(true);
    try {
      const archived = await archiveClass(classToArchive.id);
      notify.success(`${archived.title} was archived. Its sessions and bookings were kept.`);
      setClassToArchive(null);
      await loadClasses();
    } catch (error) {
      notify.error(getErrorMessage(error, 'Unable to archive the class.'));
    } finally {
      setArchiving(false);
    }
  }

  async function handleRestore(classRow) {
    setRestoringId(classRow.id);
    try {
      const restored = await restoreClass(classRow.id);
      notify.success(`${restored.title} was restored.`);
      await loadClasses();
    } catch (error) {
      notify.error(getErrorMessage(error, 'Unable to restore the class.'));
    } finally {
      setRestoringId(null);
    }
  }

  return (
    <div>
      <PageHeader
        title="Classes"
        description="Class templates with default duration and capacity. Sessions are scheduled from these."
        actions={
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            New class
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        {filters.map((filter) => (
          <button
            key={filter.value}
            type="button"
            onClick={() => setStatus(filter.value)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
              status === filter.value
                ? 'bg-ink-900 text-white shadow-sm'
                : 'bg-white text-ink-600 ring-1 ring-inset ring-stone-200 hover:bg-stone-50'
            }`}
            aria-pressed={status === filter.value}
          >
            {filter.label}
          </button>
        ))}
        <span className="ml-1 text-xs text-ink-400">
          {loading ? 'Loading…' : `${classes.length} ${classes.length === 1 ? 'class' : 'classes'}`}
        </span>
      </div>

      <Card>
        {loading ? (
          <InlineLoader label="Loading classes…" />
        ) : loadError ? (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <p className="text-sm text-red-600">{loadError}</p>
            <Button variant="secondary" size="sm" onClick={loadClasses}>
              Try again
            </Button>
          </div>
        ) : classes.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title={emptyCopy.title}
            description={emptyCopy.description}
            action={
              status !== 'archived' ? (
                <Button onClick={openCreate}>
                  <Plus className="h-4 w-4" />
                  New class
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Class</th>
                  <th>Discipline</th>
                  <th>Default duration</th>
                  <th>Default capacity</th>
                  <th>Sessions</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {classes.map((classRow) => (
                  <tr
                    key={classRow.id}
                    className={`transition hover:bg-stone-50/70 ${
                      classRow.archived ? 'bg-stone-50/40' : ''
                    }`}
                  >
                    <td className="max-w-xs">
                      <Link
                        to={`/classes/${classRow.id}`}
                        className="font-medium text-ink-900 hover:text-brand-700 hover:underline"
                      >
                        {classRow.title}
                      </Link>
                      <p className="mt-0.5 line-clamp-1 text-xs text-ink-500">
                        {classRow.description}
                      </p>
                    </td>
                    <td>
                      <Badge tone="neutral">{classRow.discipline}</Badge>
                    </td>
                    <td>
                      <span className="inline-flex items-center gap-1.5 text-ink-600">
                        <Clock className="h-3.5 w-3.5 text-ink-400" />
                        {durationLabel(classRow.defaultDuration)}
                      </span>
                    </td>
                    <td>
                      <span className="inline-flex items-center gap-1.5 text-ink-600">
                        <Users className="h-3.5 w-3.5 text-ink-400" />
                        {classRow.defaultCapacity}
                      </span>
                    </td>
                    <td className="text-ink-500">{classRow.sessionCount}</td>
                    <td>
                      {classRow.archived ? (
                        <Badge tone="amber">Archived</Badge>
                      ) : (
                        <Badge tone="green">Active</Badge>
                      )}
                    </td>
                    <td>
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openEdit(classRow)}
                          title="Edit class"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        {classRow.archived ? (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleRestore(classRow)}
                            loading={restoringId === classRow.id}
                            title="Restore class"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Restore
                          </Button>
                        ) : (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setClassToArchive(classRow)}
                            className="text-ink-500 hover:text-red-700"
                            title="Archive class"
                          >
                            <Archive className="h-3.5 w-3.5" />
                            Archive
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {status !== 'active' ? (
        <p className="mt-3 text-xs text-ink-400">
          Archived classes keep their sessions and bookings. Restore a class to schedule new
          sessions from it.
        </p>
      ) : null}

      <ClassFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSaved={handleSaved}
        classToEdit={classToEdit}
      />

      <ConfirmDialog
        open={Boolean(classToArchive)}
        onClose={() => setClassToArchive(null)}
        onConfirm={handleArchive}
        loading={archiving}
        title="Archive this class?"
        description={
          classToArchive
            ? `${classToArchive.title} will be hidden from the default class list. Its ${classToArchive.sessionCount} session(s) and all bookings are kept, and you can restore it any time.`
            : ''
        }
        confirmLabel="Archive class"
      />
    </div>
  );
}

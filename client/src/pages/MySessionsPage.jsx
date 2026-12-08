import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays } from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import { Card, CardHeader } from '../components/ui/Card.jsx';
import Badge from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import { InlineLoader } from '../components/ui/Spinner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { getErrorMessage } from '../api/client.js';
import { fetchMySessions } from '../api/sessions.js';
import { formatDate } from '../lib/format.js';
import { sessionHasStarted } from '../lib/schedule.js';

const FILTERS = [
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'past', label: 'Past' },
  { value: 'all', label: 'All' },
];

function weekday(value) {
  if (!value) return '';
  return new Intl.DateTimeFormat('en-GB', {
    weekday: 'short',
    timeZone: 'UTC',
  }).format(new Date(value));
}

export default function MySessionsPage() {
  const { user } = useAuth();
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [filter, setFilter] = useState('upcoming');

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setSessions(await fetchMySessions());
    } catch (error) {
      setLoadError(getErrorMessage(error, 'Unable to load your sessions.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const { upcoming, past, visible } = useMemo(() => {
    const next = [];
    const previous = [];
    for (const session of sessions) {
      if (sessionHasStarted(session)) previous.push(session);
      else next.push(session);
    }
    const list =
      filter === 'upcoming' ? next : filter === 'past' ? previous : sessions;
    return { upcoming: next, past: previous, visible: list };
  }, [sessions, filter]);

  return (
    <div>
      <PageHeader
        title="My sessions"
        description="Every session where you are the primary instructor or a co-instructor. This timetable is limited to you; the API scopes it from your signed-in account."
        actions={
          <Badge tone="blue">
            {upcoming.length} upcoming · {past.length} past
          </Badge>
        }
      />

      <Card>
        <CardHeader
          title="Timetable"
          description="Oldest first. Past sessions are kept for your records."
          action={
            <div className="inline-flex rounded-lg border border-stone-200 bg-stone-50 p-0.5">
              {FILTERS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setFilter(option.value)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                    filter === option.value
                      ? 'bg-white text-ink-900 shadow-sm'
                      : 'text-ink-500 hover:text-ink-800'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          }
        />

        {loading ? (
          <InlineLoader label="Loading your sessions…" />
        ) : loadError ? (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <p className="text-sm text-red-600">{loadError}</p>
            <Button variant="secondary" size="sm" onClick={load}>
              Try again
            </Button>
          </div>
        ) : visible.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title={
              filter === 'past'
                ? 'No past sessions'
                : filter === 'upcoming'
                  ? 'No upcoming sessions'
                  : 'No sessions yet'
            }
            description={
              sessions.length === 0
                ? 'Studio staff have not assigned you to any sessions yet.'
                : 'Try another filter to see the rest of your timetable.'
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Class</th>
                  <th>Time</th>
                  <th>Room</th>
                  <th>Teaching</th>
                  <th>Seats</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((session) => {
                  const isPrimary = session.primaryInstructorId === user.id;
                  const otherInstructors = session.coInstructors
                    .filter((instructor) => instructor.id !== user.id)
                    .map((instructor) => instructor.name);
                  const started = sessionHasStarted(session);

                  return (
                    <tr key={session.id} className="transition hover:bg-stone-50/70">
                      <td>
                        <p className="font-medium text-ink-900">
                          {formatDate(session.date)}
                        </p>
                        <p className="text-xs text-ink-400">
                          {weekday(session.date)}
                          {started ? ' · past' : ''}
                        </p>
                      </td>
                      <td>
                        <p className="font-medium text-ink-900">
                          {session.class.title}
                        </p>
                        <p className="text-xs text-ink-400">
                          {session.class.discipline}
                        </p>
                      </td>
                      <td className="whitespace-nowrap text-ink-600">
                        {session.startTime}
                        <span className="ml-1 text-xs text-ink-400">
                          · {session.duration} min
                        </span>
                      </td>
                      <td className="text-ink-600">{session.room.name}</td>
                      <td>
                        <Badge tone={isPrimary ? 'brand' : 'purple'}>
                          {isPrimary ? 'Primary' : 'Co-instructor'}
                        </Badge>
                        {!isPrimary ? (
                          <p className="mt-1 text-xs text-ink-500">
                            Lead: {session.primaryInstructor.name}
                          </p>
                        ) : null}
                        {otherInstructors.length > 0 ? (
                          <p className="mt-1 text-xs text-ink-400">
                            With {otherInstructors.join(', ')}
                          </p>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap text-ink-600">
                        <p>
                          {session.bookedCount} / {session.capacity}
                        </p>
                        <Link
                          to={`/bookings?sessionId=${session.id}`}
                          className="text-xs font-medium text-brand-700 underline-offset-2 hover:underline"
                        >
                          View bookings
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

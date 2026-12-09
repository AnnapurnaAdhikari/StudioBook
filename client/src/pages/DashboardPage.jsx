import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  Hourglass,
  RefreshCw,
  ShieldCheck,
  UserPlus,
  Users,
  UserX,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import { Card, CardBody, CardHeader } from '../components/ui/Card.jsx';
import Badge from '../components/ui/Badge.jsx';
import Button from '../components/ui/Button.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import { InlineLoader } from '../components/ui/Spinner.jsx';
import StatCard from '../components/dashboard/StatCard.jsx';
import AttendanceChart from '../components/dashboard/AttendanceChart.jsx';
import { getErrorMessage } from '../api/client.js';
import { fetchDashboard } from '../api/dashboard.js';
import { formatDate, formatDateTime, initials, roleLabel } from '../lib/format.js';
import {
  BOOKING_STATUS_LABELS,
  BOOKING_STATUS_TONES,
} from '../lib/schedule.js';

const STAFF_LINKS = [
  { to: '/classes', label: 'Classes', icon: BookOpen, hint: 'Browse and schedule' },
  { to: '/bookings', label: 'Bookings', icon: CalendarCheck, hint: 'Search every booking' },
  { to: '/members', label: 'Members', icon: Users, hint: 'Membership directory' },
  { to: '/team', label: 'Team', icon: ShieldCheck, hint: 'Staff and instructors' },
];

const INSTRUCTOR_LINKS = [
  { to: '/my-sessions', label: 'My sessions', icon: CalendarDays, hint: 'Your timetable' },
  { to: '/bookings', label: 'My bookings', icon: CalendarCheck, hint: 'Sessions you teach' },
];

const STATUS_BARS = {
  BOOKED: 'bg-emerald-500',
  WAITLISTED: 'bg-amber-400',
  ATTENDED: 'bg-sky-500',
  NO_SHOW: 'bg-red-400',
  CANCELLED: 'bg-stone-300',
};

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function DashboardPage() {
  const { user, isStaff } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async ({ quiet = false } = {}) => {
    if (quiet) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      setData(await fetchDashboard());
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load the dashboard.'));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const quickLinks = isStaff ? STAFF_LINKS : INSTRUCTOR_LINKS;

  return (
    <div>
      <PageHeader
        title={`${greeting()}, ${user.name.split(' ')[0]}`}
        description={
          isStaff
            ? 'The studio today, how bookings are split and how attendance is trending.'
            : 'Your teaching today, how bookings are split and how attendance is trending.'
        }
        actions={
          <>
            <Badge tone={isStaff ? 'brand' : 'blue'}>{roleLabel(user.role)}</Badge>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => load({ quiet: true })}
              loading={refreshing}
              disabled={loading}
            >
              {refreshing ? null : <RefreshCw className="h-3.5 w-3.5" />}
              Refresh
            </Button>
          </>
        }
      />

      {loading ? (
        <Card>
          <InlineLoader label="Counting today's studio activity…" />
        </Card>
      ) : error ? (
        <Card>
          <CardBody>
            <div className="flex flex-wrap items-center gap-3">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-600">
                <AlertTriangle className="h-4.5 w-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-ink-800">
                  The dashboard could not load
                </p>
                <p className="mt-0.5 text-xs text-ink-500">{error}</p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => load()}>
                Try again
              </Button>
            </div>
          </CardBody>
        </Card>
      ) : data ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Sessions today"
              value={data.headline.sessionsToday}
              hint={formatDate(data.period.today)}
              icon={CalendarDays}
              accent="brand"
              to={isStaff ? '/classes' : '/my-sessions'}
            />
            <StatCard
              label="Bookings made today"
              value={data.headline.bookingsMadeToday}
              hint="Created today in studio time"
              icon={UserPlus}
              accent="green"
              to="/bookings"
            />
            <StatCard
              label="No-shows this week"
              value={data.headline.noShowsThisWeek}
              hint="Current Monday–Sunday week"
              icon={UserX}
              accent="red"
              to="/bookings?status=NO_SHOW"
            />
            <StatCard
              label="Members waitlisted"
              value={data.headline.waitlistedMembers}
              hint={
                isStaff
                  ? 'Distinct members waiting for a seat'
                  : 'Distinct members on your waitlists'
              }
              icon={Hourglass}
              accent="amber"
              to="/bookings?status=WAITLISTED"
            />
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader
                title="Attendance by week"
                description={
                  isStaff
                    ? 'Attended and no-show bookings for sessions in the last eight weeks.'
                    : 'Attended and no-show bookings on your sessions in the last eight weeks.'
                }
                action={<Badge tone="neutral">8 weeks</Badge>}
              />
              <CardBody>
                <AttendanceChart weeks={data.attendanceByWeek} />
              </CardBody>
            </Card>

            <Card>
              <CardHeader
                title="Bookings by status"
                description="Current status of every booking you can see."
              />
              <CardBody>
                <StatusBreakdown rows={data.breakdowns.byStatus} />
              </CardBody>
            </Card>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader
                title="Bookings by class"
                description={
                  isStaff
                    ? 'Every class, ordered by booking volume. Open a class breakdown in the booking list.'
                    : 'Your classes, ordered by booking volume.'
                }
                action={
                  <Link
                    to="/bookings"
                    className="text-xs font-medium text-brand-700 underline-offset-2 hover:underline"
                  >
                    All bookings
                  </Link>
                }
              />
              <CardBody>
                <ClassBreakdown rows={data.breakdowns.byClass} />
              </CardBody>
            </Card>

            <Card>
              <CardHeader title="Jump to" />
              <CardBody>
                <div className="space-y-1">
                  {quickLinks.map((link) => (
                    <Link
                      key={link.to}
                      to={link.to}
                      className="group flex items-center gap-3 rounded-lg px-2 py-2 transition hover:bg-stone-50"
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-ink-500 group-hover:bg-brand-50 group-hover:text-brand-700">
                        <link.icon className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-ink-800">
                          {link.label}
                        </span>
                        <span className="block text-xs text-ink-500">
                          {link.hint}
                        </span>
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-ink-300 group-hover:text-brand-600" />
                    </Link>
                  ))}
                </div>

                <div className="mt-4 flex items-center gap-3 border-t border-stone-100 pt-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink-900 text-xs font-semibold text-white">
                    {initials(user.name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-ink-900">
                      {user.name}
                    </p>
                    <p className="truncate text-xs text-ink-500">{user.email}</p>
                  </div>
                  <Badge tone={isStaff ? 'brand' : 'blue'}>
                    {roleLabel(user.role)}
                  </Badge>
                </div>
              </CardBody>
            </Card>
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 text-xs text-ink-400">
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-3.5 w-3.5" aria-hidden="true" />
              {data.scope.label} · updated {formatDateTime(data.generatedAt)}
            </span>
            <span>
              {isStaff
                ? 'Every number is calculated on the server from live data.'
                : 'Only sessions you lead or co-teach are included.'}
            </span>
          </div>
        </>
      ) : null}
    </div>
  );
}

function StatusBreakdown({ rows }) {
  const max = Math.max(1, ...rows.map((row) => row.count));

  return (
    <div className="space-y-3">
      {rows.map((row) => (
        <div key={row.status}>
          <div className="flex items-center justify-between gap-2 text-xs">
            <Badge tone={BOOKING_STATUS_TONES[row.status] ?? 'neutral'}>
              {BOOKING_STATUS_LABELS[row.status] ?? row.status}
            </Badge>
            <span className="font-medium tabular-nums text-ink-700">
              {row.count}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
            <div
              className={`h-full rounded-full ${STATUS_BARS[row.status] ?? 'bg-stone-300'}`}
              style={{ width: `${(row.count / max) * 100}%` }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function ClassBreakdown({ rows }) {
  if (rows.length === 0) {
    return (
      <EmptyState
        icon={BookOpen}
        title="No bookings yet"
        description="Once members are booked into a session, the class split appears here."
      />
    );
  }

  const max = Math.max(1, ...rows.map((row) => row.count));

  return (
    <div className="space-y-3">
      {rows.map((row) => (
        <Link
          key={row.classId}
          to={`/bookings?classId=${encodeURIComponent(row.classId)}`}
          className="group block rounded-lg px-1 py-0.5"
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <span className="truncate text-sm font-medium text-ink-700 group-hover:text-brand-700">
                {row.title}
              </span>
              {row.archived ? <Badge tone="neutral">Archived</Badge> : null}
            </span>
            <span className="shrink-0 font-medium tabular-nums text-ink-700">
              {row.count} {row.count === 1 ? 'booking' : 'bookings'}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-stone-100">
            <div
              className="h-full rounded-full bg-brand-400 group-hover:bg-brand-500"
              style={{ width: `${(row.count / max) * 100}%` }}
            />
          </div>
        </Link>
      ))}
    </div>
  );
}

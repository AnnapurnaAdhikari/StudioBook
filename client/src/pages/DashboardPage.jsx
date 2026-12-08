import { Link } from 'react-router-dom';
import { BadgeCheck, CalendarRange, Check, Clock, ShieldCheck, Users, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import PageHeader from '../components/ui/PageHeader.jsx';
import { Card, CardBody, CardHeader } from '../components/ui/Card.jsx';
import Badge from '../components/ui/Badge.jsx';
import { formatDate, initials, roleLabel } from '../lib/format.js';

const STAFF_PERMISSIONS = [
  'Create, edit and archive classes',
  'Schedule sessions with a room and primary instructor',
  'Add members and set membership expiry',
  'Create, cancel and settle bookings for any session',
  'View every session, booking and studio report',
];

const INSTRUCTOR_PERMISSIONS = [
  'See sessions where you are primary or co-instructor',
  'Open your own timetable from the sidebar',
  'Find bookings for the sessions you teach',
];

const INSTRUCTOR_RESTRICTIONS = [
  'Cannot create classes or sessions',
  'Cannot add members or create bookings',
  'Cannot cancel or settle bookings',
  'Cannot see bookings for sessions you do not teach',
];

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

export default function DashboardPage() {
  const { user, isStaff } = useAuth();
  const permissions = isStaff ? STAFF_PERMISSIONS : INSTRUCTOR_PERMISSIONS;

  return (
    <div>
      <PageHeader
        title={`${greeting()}, ${user.name.split(' ')[0]}`}
        description={
          isStaff
            ? 'You are signed in to the studio staff workspace.'
            : 'You are signed in to the instructor workspace.'
        }
        actions={
          <Badge tone={isStaff ? 'brand' : 'blue'}>
            {roleLabel(user.role)}
          </Badge>
        }
      />

      <div className="grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="What your role can do"
            description="These permissions are enforced by the API on every request, not just hidden in the interface."
            action={<ShieldCheck className="h-5 w-5 text-ink-300" />}
          />
          <CardBody>
            <ul className="grid gap-2.5 sm:grid-cols-2">
              {permissions.map((permission) => (
                <li key={permission} className="flex items-start gap-2 text-sm text-ink-600">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{permission}</span>
                </li>
              ))}
            </ul>

            {!isStaff ? (
              <div className="mt-5 rounded-lg border border-stone-200 bg-stone-50 px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wider text-ink-400">
                  Restrictions
                </p>
                <ul className="mt-2 space-y-1.5">
                  {INSTRUCTOR_RESTRICTIONS.map((restriction) => (
                    <li key={restriction} className="flex items-start gap-2 text-xs text-ink-500">
                      <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-400" />
                      <span>{restriction}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Your account" />
          <CardBody>
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-full bg-ink-900 text-sm font-semibold text-white">
                {initials(user.name)}
              </span>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink-900">{user.name}</p>
                <p className="truncate text-xs text-ink-500">{user.email}</p>
              </div>
            </div>
            <dl className="mt-4 space-y-2.5 border-t border-stone-100 pt-4 text-sm">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-500">Role</dt>
                <dd>
                  <Badge tone={isStaff ? 'brand' : 'blue'}>{roleLabel(user.role)}</Badge>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-500">Account created</dt>
                <dd className="text-ink-700">{formatDate(user.createdAt)}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-ink-500">Session</dt>
                <dd className="inline-flex items-center gap-1.5 text-ink-700">
                  <BadgeCheck className="h-3.5 w-3.5 text-emerald-500" />
                  Active
                </dd>
              </div>
            </dl>
          </CardBody>
        </Card>
      </div>

      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <Card>
          <CardBody className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
              <CalendarRange className="h-4.5 w-4.5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-ink-900">Studio operations</p>
              <p className="mt-0.5 text-xs leading-5 text-ink-500">
                Classes, sessions and bookings are managed from the sidebar. Every rule is
                enforced by the API on each request.
              </p>
            </div>
          </CardBody>
        </Card>
        <Card>
          <CardBody className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-stone-100 text-ink-500">
              <Clock className="h-4.5 w-4.5" />
            </span>
            <div>
              <p className="text-sm font-semibold text-ink-900">Sessions and attendance</p>
              <p className="mt-0.5 text-xs leading-5 text-ink-500">
                {isStaff
                  ? 'Schedules, attendance and analytics will appear here as the modules ship.'
                  : 'Your timetable lists every session you lead or co-teach, with a link to each session’s bookings.'}
              </p>
              {!isStaff ? (
                <div className="mt-1.5 flex flex-wrap gap-3">
                  <Link
                    to="/my-sessions"
                    className="text-xs font-medium text-brand-700 underline-offset-2 hover:underline"
                  >
                    Open my sessions
                  </Link>
                  <Link
                    to="/bookings"
                    className="text-xs font-medium text-brand-700 underline-offset-2 hover:underline"
                  >
                    Find bookings
                  </Link>
                </div>
              ) : null}
            </div>
          </CardBody>
        </Card>
      </div>

      <div className="mt-5 flex items-center gap-2 rounded-lg border border-stone-200 bg-paper px-4 py-3 text-xs text-ink-500">
        <Users className="h-3.5 w-3.5 shrink-0 text-ink-400" />
        Signed in as {user.email} · {roleLabel(user.role)}
      </div>
    </div>
  );
}

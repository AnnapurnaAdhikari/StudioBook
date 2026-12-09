import {
  BellRing,
  BookOpen,
  CalendarCheck,
  CalendarDays,
  DoorOpen,
  LayoutDashboard,
  Users,
  UsersRound,
} from 'lucide-react';

// Navigation grows as modules are implemented. Items carry the roles allowed to
// see them; the backend still enforces every permission independently.
export const navItems = [
  {
    to: '/',
    label: 'Dashboard',
    icon: LayoutDashboard,
    end: true,
    roles: ['STAFF', 'INSTRUCTOR'],
  },
  {
    to: '/alerts',
    label: 'Alerts',
    icon: BellRing,
    roles: ['STAFF'],
  },
  {
    to: '/classes',
    label: 'Classes',
    icon: BookOpen,
    roles: ['STAFF'],
  },
  {
    to: '/my-sessions',
    label: 'My sessions',
    icon: CalendarDays,
    roles: ['INSTRUCTOR'],
  },
  {
    to: '/bookings',
    label: 'Bookings',
    icon: CalendarCheck,
    roles: ['STAFF', 'INSTRUCTOR'],
  },
  {
    to: '/rooms',
    label: 'Rooms',
    icon: DoorOpen,
    roles: ['STAFF'],
  },
  {
    to: '/members',
    label: 'Members',
    icon: UsersRound,
    roles: ['STAFF'],
  },
  {
    to: '/team',
    label: 'Team & accounts',
    icon: Users,
    roles: ['STAFF'],
  },
];

export function titleForPath(pathname) {
  const match = [...navItems]
    .sort((a, b) => b.to.length - a.to.length)
    .find((item) => (item.end ? pathname === item.to : pathname.startsWith(item.to)));
  return match?.label || 'Studio North';
}

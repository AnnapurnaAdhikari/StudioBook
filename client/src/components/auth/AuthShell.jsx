import { Link } from 'react-router-dom';
import { CalendarDays, ShieldCheck, Users } from 'lucide-react';

const highlights = [
  {
    icon: CalendarDays,
    title: 'One schedule, one source of truth',
    text: 'Classes, sessions, rooms and instructors in a single weekly view.',
  },
  {
    icon: Users,
    title: 'A waitlist that actually moves',
    text: 'Cancellations promote the next member automatically, in order.',
  },
  {
    icon: ShieldCheck,
    title: 'Permissions the server enforces',
    text: 'Staff manage the studio. Instructors see only their own sessions.',
  },
];

// Shared chrome for sign in, registration and OAuth completion so every public
// auth screen has the same branding and layout.
export default function AuthShell({ children }) {
  return (
    <div className="grid min-h-screen bg-paper lg:grid-cols-[1.05fr_1fr]">
      <div className="relative hidden overflow-hidden bg-ink-900 px-12 py-12 lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-32 h-96 w-96 rounded-full bg-brand-500/10 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-brand-500/5 blur-3xl"
        />

        <div className="relative">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500 text-base font-bold text-ink-950">
              S
            </span>
            <div>
              <p className="text-base font-semibold tracking-tight text-white">StudioBook</p>
              <p className="text-xs text-ink-400">Class booking & studio operations</p>
            </div>
          </div>

          <h1 className="mt-16 max-w-md text-4xl font-semibold leading-[1.15] tracking-tight text-white">
            The schedule, the waitlist and the front desk — finally in one place.
          </h1>
          <p className="mt-4 max-w-md text-sm leading-6 text-ink-400">
            Replace the sign-up sheet and the binder. Track every seat, every membership and
            every no-show without guessing.
          </p>

          <ul className="mt-10 space-y-5">
            {highlights.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.title} className="flex gap-3">
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/5 text-brand-400 ring-1 ring-inset ring-white/10">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-white">{item.title}</p>
                    <p className="mt-0.5 text-xs leading-5 text-ink-400">{item.text}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>

        <p className="relative text-[11px] text-ink-500">
          StudioBook · Class booking & studio operations
        </p>
      </div>

      <div className="flex flex-col justify-center px-5 py-10 sm:px-10 lg:px-14">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink-900 text-base font-bold text-brand-400">
              S
            </span>
            <div>
              <p className="text-base font-semibold tracking-tight text-ink-900">StudioBook</p>
              <p className="text-xs text-ink-500">Class booking & studio operations</p>
            </div>
          </div>
          {children}

          <p className="mt-8 text-center text-[11px] text-ink-400">
            <Link to="/privacy" className="underline-offset-2 hover:text-ink-600 hover:underline">
              Privacy
            </Link>
            <span className="px-1.5" aria-hidden="true">
              ·
            </span>
            <Link to="/terms" className="underline-offset-2 hover:text-ink-600 hover:underline">
              Terms
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}

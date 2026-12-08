import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  CalendarDays,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { getErrorMessage } from '../api/client.js';
import Input from '../components/ui/Input.jsx';
import Button from '../components/ui/Button.jsx';

const demoAccounts = {
  staff: { email: 'staff@studio.test', password: 'StudioStaff123!' },
  instructor: { email: 'instructor@studio.test', password: 'Instructor123!' },
};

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

export default function LoginPage() {
  const { login } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      notify.success(`Welcome back, ${user.name.split(' ')[0]}.`);
      navigate('/', { replace: true });
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to sign in. Please try again.'));
    } finally {
      setSubmitting(false);
    }
  }

  function useDemo(account) {
    setEmail(demoAccounts[account].email);
    setPassword(demoAccounts[account].password);
    setError('');
  }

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
              N
            </span>
            <div>
              <p className="text-base font-semibold tracking-tight text-white">Studio North</p>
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
          Studio North · Internal operations · Authorised users only
        </p>
      </div>

      <div className="flex flex-col justify-center px-5 py-10 sm:px-10 lg:px-14">
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-ink-900 text-base font-bold text-brand-400">
              N
            </span>
            <div>
              <p className="text-base font-semibold tracking-tight text-ink-900">Studio North</p>
              <p className="text-xs text-ink-500">Class booking & studio operations</p>
            </div>
          </div>

          <h2 className="text-2xl font-semibold tracking-tight text-ink-900">Sign in</h2>
          <p className="mt-1 text-sm text-ink-500">
            Use your studio account to open the workspace.
          </p>

          {error ? (
            <div
              role="alert"
              className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-700"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <Input
              label="Email address"
              type="email"
              autoComplete="email"
              placeholder="you@studio.test"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              prefix={<Mail className="h-4 w-4" />}
              required
            />

            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Your password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              prefix={<Lock className="h-4 w-4" />}
              suffix={
                <button
                  type="button"
                  onClick={() => setShowPassword((shown) => !shown)}
                  className="rounded p-1.5 text-ink-400 transition hover:bg-stone-100 hover:text-ink-700"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              }
              required
            />

            <Button type="submit" className="w-full" size="lg" loading={submitting}>
              {submitting ? 'Signing in…' : 'Sign in'}
            </Button>
          </form>

          <div className="mt-8 border-t border-stone-200 pt-5">
            <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-400">
              <KeyRound className="h-3.5 w-3.5" />
              Demo accounts
            </p>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              <Button variant="secondary" size="sm" onClick={() => useDemo('staff')}>
                Fill staff login
              </Button>
              <Button variant="secondary" size="sm" onClick={() => useDemo('instructor')}>
                Fill instructor
              </Button>
            </div>
            <p className="mt-2.5 flex items-start gap-1.5 text-[11px] leading-4 text-ink-400">
              <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
              Seeded for review. The staff account can manage accounts; the instructor account
              cannot.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

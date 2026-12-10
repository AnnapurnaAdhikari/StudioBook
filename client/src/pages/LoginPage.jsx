import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { fetchAuthProviders } from '../api/auth.js';
import { getErrorMessage } from '../api/client.js';
import AuthShell from '../components/auth/AuthShell.jsx';
import GoogleButton from '../components/auth/GoogleButton.jsx';
import Input from '../components/ui/Input.jsx';
import Button from '../components/ui/Button.jsx';

const demoAccounts = {
  staff: { email: 'staff@studio.test', password: 'StudioStaff123!' },
  instructor: { email: 'instructor@studio.test', password: 'Instructor123!' },
};

const googleErrorMessages = {
  google_denied: 'Google sign-in was cancelled.',
  google_not_configured:
    'Google sign-in is not configured on this deployment. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to enable it.',
  google_exchange_failed: 'Google could not complete the sign-in exchange. Please try again.',
  google_profile_failed: 'Google did not return your profile. Please try again.',
  google_email_unverified:
    'That Google account does not have a verified email address.',
  google_invalid_state: 'The Google sign-in link expired or was invalid. Please try again.',
  google_sign_in_failed: 'Google sign-in could not be completed. Please try again.',
};

export default function LoginPage() {
  const { login } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [providers, setProviders] = useState({ google: false, registration: true });
  const [providersLoaded, setProvidersLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchAuthProviders()
      .then((data) => {
        if (!cancelled) setProviders(data);
      })
      .catch(() => {
        // The password form still works if the capability probe fails.
      })
      .finally(() => {
        if (!cancelled) setProvidersLoaded(true);
      });

    const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const oauthError = params.get('error');
    if (oauthError) {
      setError(googleErrorMessages[oauthError] || googleErrorMessages.google_sign_in_failed);
      window.history.replaceState(null, '', window.location.pathname);
    }

    return () => {
      cancelled = true;
    };
  }, []);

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
    <AuthShell>
      <h2 className="text-2xl font-semibold tracking-tight text-ink-900">Sign in</h2>
      <p className="mt-1 text-sm text-ink-500">
        Use your StudioBook account to open the workspace.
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

      <div className="mt-4 flex items-center gap-3">
        <span className="h-px flex-1 bg-stone-200" />
        <span className="text-[11px] font-medium uppercase tracking-wider text-ink-400">or</span>
        <span className="h-px flex-1 bg-stone-200" />
      </div>

      <GoogleButton enabled={providers.google} />
      {providersLoaded && !providers.google ? (
        <p className="mt-2 text-[11px] leading-4 text-ink-400">
          Google sign-in is not configured on this deployment.
        </p>
      ) : null}

      <p className="mt-6 text-center text-sm text-ink-500">
        New to StudioBook?{' '}
        <Link
          to="/register"
          className="font-medium text-ink-900 underline-offset-2 hover:underline"
        >
          Create an account
        </Link>
      </p>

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
    </AuthShell>
  );
}

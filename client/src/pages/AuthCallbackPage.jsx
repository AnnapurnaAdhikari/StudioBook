import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { FullPageLoader } from '../components/ui/Spinner.jsx';

// Landing point for the Google OAuth redirect. The token arrives in the URL
// fragment so it is never sent to the server or written to access logs; it is
// removed from the address bar as soon as it has been read.
export default function AuthCallbackPage() {
  const { completeLogin } = useAuth();
  const navigate = useNavigate();
  const started = useRef(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (started.current) return;
    started.current = true;

    const params = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const token = params.get('token');

    if (!token) {
      setError('Google sign-in did not return a session. Please try again.');
      return;
    }

    window.history.replaceState(null, '', window.location.pathname);

    completeLogin(token)
      .then(() => navigate('/', { replace: true }))
      .catch(() => {
        setError('That sign-in link is no longer valid. Please sign in again.');
      });
  }, [completeLogin, navigate]);

  if (!error) {
    return <FullPageLoader label="Finishing sign-in…" />;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-5">
      <div className="w-full max-w-sm rounded-xl border border-stone-200 bg-white p-6 text-center shadow-sm">
        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-red-50 text-red-600">
          <AlertCircle className="h-5 w-5" />
        </span>
        <h1 className="mt-4 text-lg font-semibold tracking-tight text-ink-900">
          Sign-in failed
        </h1>
        <p className="mt-1 text-sm text-ink-500">{error}</p>
        <Link
          to="/login"
          className="mt-5 inline-flex h-10 items-center justify-center rounded-lg bg-brand-500 px-4 text-sm font-medium text-ink-950 shadow-sm transition hover:bg-brand-400"
        >
          Back to sign in
        </Link>
      </div>
    </div>
  );
}

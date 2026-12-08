import { Link, Navigate } from 'react-router-dom';
import { ShieldX } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { Button } from './ui/index.js';

export function ForbiddenPage() {
  const { user } = useAuth();

  return (
    <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-600">
        <ShieldX className="h-7 w-7" />
      </div>
      <h1 className="text-xl font-semibold text-ink-900">Access denied</h1>
      <p className="mt-1 max-w-md text-sm text-ink-500">
        This area is limited to studio staff. Your account is signed in as{' '}
        <span className="font-medium text-ink-700">{user.role === 'INSTRUCTOR' ? 'an instructor' : user.role}</span>,
        and the server enforces that restriction.
      </p>
      <Link to="/" className="mt-5">
        <Button variant="secondary">Back to dashboard</Button>
      </Link>
    </div>
  );
}

export function RequireRole({ roles, children }) {
  const { user, initializing } = useAuth();

  if (initializing) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <ForbiddenPage />;

  return children;
}

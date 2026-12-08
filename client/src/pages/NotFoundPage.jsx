import { Link } from 'react-router-dom';
import Button from '../components/ui/Button.jsx';

export default function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-canvas px-6 text-center">
      <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-600">404</p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight text-ink-900">
        Page not found
      </h1>
      <p className="mt-1 max-w-md text-sm text-ink-500">
        The page you are looking for does not exist or may have moved.
      </p>
      <Link to="/" className="mt-6">
        <Button variant="secondary">Back to dashboard</Button>
      </Link>
    </div>
  );
}

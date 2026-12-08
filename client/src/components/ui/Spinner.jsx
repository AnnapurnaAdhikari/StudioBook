import { Loader2 } from 'lucide-react';

export function Spinner({ className = 'h-5 w-5' }) {
  return <Loader2 className={`animate-spin text-ink-400 ${className}`} aria-hidden="true" />;
}

export function FullPageLoader({ label = 'Loading workspace…' }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas">
      <div className="flex flex-col items-center gap-3 text-sm text-ink-500">
        <Spinner className="h-7 w-7" />
        <p>{label}</p>
      </div>
    </div>
  );
}

export function InlineLoader({ label = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-ink-500">
      <Spinner />
      <span>{label}</span>
    </div>
  );
}

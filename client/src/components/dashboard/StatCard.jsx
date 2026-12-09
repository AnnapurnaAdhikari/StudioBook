import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { Card } from '../ui/Card.jsx';

const accents = {
  brand: 'bg-brand-50 text-brand-700',
  green: 'bg-emerald-50 text-emerald-700',
  red: 'bg-red-50 text-red-600',
  amber: 'bg-amber-50 text-amber-700',
  sky: 'bg-sky-50 text-sky-700',
};

export default function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  accent = 'brand',
  to,
}) {
  const content = (
    <>
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-medium uppercase tracking-wide text-ink-500">
          {label}
        </p>
        <span
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${accents[accent] ?? accents.brand}`}
        >
          {Icon ? <Icon className="h-4.5 w-4.5" aria-hidden="true" /> : null}
        </span>
      </div>
      <p className="mt-3 text-3xl font-semibold tabular-nums tracking-tight text-ink-900">
        {value}
      </p>
      <div className="mt-1 flex items-end justify-between gap-3">
        <p className="text-xs leading-5 text-ink-500">{hint}</p>
        {to ? (
          <ArrowUpRight
            className="h-3.5 w-3.5 shrink-0 text-ink-300 transition group-hover:text-brand-600"
            aria-hidden="true"
          />
        ) : null}
      </div>
    </>
  );

  if (!to) {
    return <Card className="p-5">{content}</Card>;
  }

  return (
    <Card
      as={Link}
      to={to}
      className="group block p-5 transition hover:border-brand-300 hover:shadow-[var(--shadow-lift)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40"
    >
      {content}
    </Card>
  );
}

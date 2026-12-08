import { Loader2 } from 'lucide-react';

const variants = {
  primary:
    'bg-brand-500 text-ink-950 hover:bg-brand-400 active:bg-brand-600 border border-transparent shadow-sm',
  secondary:
    'bg-white text-ink-700 border border-stone-300 hover:bg-stone-50 active:bg-stone-100 shadow-sm',
  ghost: 'bg-transparent text-ink-600 hover:bg-stone-100 hover:text-ink-900 border border-transparent',
  danger:
    'bg-red-600 text-white border border-transparent hover:bg-red-500 active:bg-red-700 shadow-sm',
};

const sizes = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-11 px-5 text-sm gap-2',
};

export default function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  loading = false,
  disabled,
  type = 'button',
  ...props
}) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center rounded-lg font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/50 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-60 ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}

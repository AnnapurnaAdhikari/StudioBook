import { useId } from 'react';

export default function Input({
  label,
  hint,
  error,
  id,
  className = '',
  prefix,
  suffix,
  ...props
}) {
  const generatedId = useId();
  const inputId = id || generatedId;

  return (
    <div className={className}>
      {label ? (
        <label htmlFor={inputId} className="field-label">
          {label}
        </label>
      ) : null}
      <div className="relative">
        {prefix ? (
          <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-ink-400">
            {prefix}
          </span>
        ) : null}
        <input
          id={inputId}
          className={`field-input ${prefix ? 'pl-9' : ''} ${suffix ? 'pr-10' : ''} ${
            error ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20' : ''
          }`}
          aria-invalid={error ? 'true' : undefined}
          {...props}
        />
        {suffix ? (
          <span className="absolute inset-y-0 right-2 flex items-center">{suffix}</span>
        ) : null}
      </div>
      {error ? (
        <p className="mt-1.5 text-xs text-red-600">{error}</p>
      ) : hint ? (
        <p className="field-hint">{hint}</p>
      ) : null}
    </div>
  );
}

import { useId } from 'react';

export default function Textarea({
  label,
  hint,
  error,
  id,
  className = '',
  rows = 4,
  ...props
}) {
  const generatedId = useId();
  const textareaId = id || generatedId;

  return (
    <div className={className}>
      {label ? (
        <label htmlFor={textareaId} className="field-label">
          {label}
        </label>
      ) : null}
      <textarea
        id={textareaId}
        rows={rows}
        className={`field-input resize-y leading-6 ${
          error ? 'border-red-400 focus:border-red-500 focus:ring-red-500/20' : ''
        }`}
        aria-invalid={error ? 'true' : undefined}
        {...props}
      />
      {error ? (
        <p className="mt-1.5 text-xs text-red-600">{error}</p>
      ) : hint ? (
        <p className="field-hint">{hint}</p>
      ) : null}
    </div>
  );
}

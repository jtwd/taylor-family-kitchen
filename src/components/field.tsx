import type { InputHTMLAttributes } from "react";

type FieldProps = InputHTMLAttributes<HTMLInputElement> & {
  name: string;
  label: string;
  hint?: string;
  error?: string;
};

/** An explicit label keeps hint and error text out of the control's accessible name. */
export function Field({ name, label, hint, error, id = name, ...input }: FieldProps) {
  const described = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");
  return (
    <div className="field">
      <label htmlFor={id}>{label}{input.required && <span aria-hidden="true"> *</span>}</label>
      {hint && <span id={`${id}-hint`} className="hint">{hint}</span>}
      <input id={id} name={name} aria-invalid={error ? "true" : undefined}
        aria-describedby={described || undefined} {...input} />
      {error && <span id={`${id}-error`} className="error-text">{error}</span>}
    </div>
  );
}

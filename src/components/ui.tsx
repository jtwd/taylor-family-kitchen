import { CheckCircle2, ChevronDown, CircleAlert, LoaderCircle } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";

export function PageHeading({ title, description, children }: {
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="page-heading">
      <div>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {children}
    </header>
  );
}

export function Button({ pending, disabled, className = "", type = "button", children, ...props }:
  ButtonHTMLAttributes<HTMLButtonElement> & { pending?: boolean }) {
  return (
    <button type={type} className={`button ${className}`} disabled={disabled || pending}
      aria-busy={pending || undefined} {...props}>
      {pending && <LoaderCircle aria-hidden="true" className="busy" />}
      {children}
    </button>
  );
}

export function Feedback({ error, message, pending }: { error?: string; message?: string; pending?: boolean }) {
  const Status = pending ? LoaderCircle : CheckCircle2;
  return (
    <>
      <p className="feedback" role="alert">{error && <><CircleAlert aria-hidden="true" />{error}</>}</p>
      <p className="feedback" role="status">{!error && message && <><Status aria-hidden="true" className={pending ? "busy" : undefined} />{message}</>}</p>
    </>
  );
}

export function EmptyState({ icon, title, children }: {
  icon?: ReactNode;
  title: string;
  children?: ReactNode;
}) {
  return <div className="empty">{icon}<h2>{title}</h2>{children}</div>;
}

export function Disclosure({ label, children }: { label: ReactNode; children: ReactNode }) {
  return (
    <details className="disclosure">
      <summary>{label}<ChevronDown aria-hidden="true" size={18} /></summary>
      {children}
    </details>
  );
}

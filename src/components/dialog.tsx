"use client";

import { X } from "lucide-react";
import { useId, useRef, type ReactNode } from "react";

type Props = {
  trigger: ReactNode;
  title: string;
  label?: string;
  className?: string;
  children: ReactNode;
};

/** Native modal focus trapping, Escape handling and focus restoration. */
export function Dialog({ trigger, title, label, className = "button secondary", children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  return (
    <>
      <button type="button" className={className} aria-haspopup="dialog" aria-label={label}
        onClick={() => ref.current?.showModal()}>
        {trigger}
      </button>
      <dialog className="sheet" ref={ref} aria-labelledby={titleId}>
        <header className="sheet-heading">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="icon-button" aria-label="Close" onClick={() => ref.current?.close()}>
            <X aria-hidden="true" />
          </button>
        </header>
        {children}
      </dialog>
    </>
  );
}

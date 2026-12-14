"use client";

import { CheckCircle2 } from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

const Result = createContext<((message: string) => void) | null>(null);

export function useGroupResult() {
  return useContext(Result);
}

/** A review or removal can unmount its own controls. Keep the outcome and a focus target in the list. */
export function ActionGroup({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState("");
  const output = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (message && document.activeElement === document.body) output.current?.focus();
  }, [message]);

  return (
    <Result.Provider value={setMessage}>
      <p className="feedback group-result" role="status" ref={output} tabIndex={-1}>
        {message && <><CheckCircle2 aria-hidden="true" />{message}</>}
      </p>
      {children}
    </Result.Provider>
  );
}

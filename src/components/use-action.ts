"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export async function request<T = unknown>(path: string, body?: object, method = "POST"): Promise<T> {
  const isUpload = body instanceof FormData;
  const response = await fetch(path, {
    method,
    headers: body && !isUpload ? { "content-type": "application/json" } : undefined,
    body: isUpload ? body : body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data == null) {
    throw new Error(data?.error || "We couldn't save that. Please try again.");
  }
  return data;
}

export function errorText(error: unknown) {
  return error instanceof Error && !(error instanceof TypeError)
    ? error.message
    : "Couldn’t connect. Check your connection and try again.";
}

/** Keep controls pending through the server refresh, and expose recoverable failures in place. */
export function useAction() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  function clear() {
    setError("");
    setMessage("");
  }

  function run(action: () => Promise<unknown>, success = "", refresh = true) {
    if (pending) return;
    clear();
    startTransition(async () => {
      try {
        await action();
        setMessage(success);
        if (refresh) router.refresh();
      } catch (reason) {
        setError(errorText(reason));
      }
    });
  }

  return { pending, error, message, run, clear };
}

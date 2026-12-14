"use client";

import NextLink, { useLinkStatus } from "next/link";
import type { ComponentProps } from "react";
import { createPortal } from "react-dom";

// Keep the current view and its focus target in place while fetching the next one.
function LinkProgress() {
  const { pending } = useLinkStatus();
  return pending ? createPortal(
    <span className="route-progress" role="status"><span className="sr-only">Loading…</span></span>,
    document.body,
  ) : null;
}

export function Link({ children, ...props }: ComponentProps<typeof NextLink>) {
  return <NextLink {...props}>{children}<LinkProgress /></NextLink>;
}

"use client";

import { CircleAlert } from "lucide-react";
import { Link } from "@/components/link";
import { Button } from "@/components/ui";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="empty section">
      <CircleAlert aria-hidden="true" />
      <h1>We couldn’t load this page</h1>
      <p role="alert">Try again in a moment. If the problem continues, return to the menu.</p>
      <div className="row">
        <Button onClick={reset}>Try again</Button>
        <Link href="/" className="button secondary">Weekly menu</Link>
      </div>
    </div>
  );
}

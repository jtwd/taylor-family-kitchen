"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function EstimateClient({ id }: { id: number }) {
  const router = useRouter();
  const [error, setError] = useState("");
  return (
    <div>
      <button
        className="ghost"
        type="button"
        onClick={async () => {
          setError("");
          const response = await fetch(`/api/app/recipes/${id}/estimate`, { method: "POST" });
          if (!response.ok) {
            const data = (await response.json().catch(() => ({}))) as { error?: string };
            setError(data.error || "Couldn't estimate that.");
            return;
          }
          router.refresh();
        }}
      >
        Estimate the blank nutrients
      </button>
      {error ? <p className="error">{error}</p> : null}
    </div>
  );
}

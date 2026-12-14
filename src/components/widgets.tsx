"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { SCORE_LABEL } from "@/lib/types";

async function post(url: string, body?: unknown, method = "POST") {
  const response = await fetch(url, {
    method,
    headers: body ? { "content-type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await response.json().catch(() => ({}))) as { error?: string };
  if (!response.ok) throw new Error(data.error || "That didn't work.");
  return data;
}

export function RatingButtons({ recipeId, score }: { recipeId: number; score: number | null }) {
  const router = useRouter();
  const [current, setCurrent] = useState(score);
  const [error, setError] = useState("");
  const choices = [1, 2, 3, 0];
  return (
    <div>
      <div className="row">
        {choices.map((value) => (
          <button
            key={value}
            type="button"
            className={current === value ? "score on" : "score"}
            onClick={async () => {
              const next = current === value ? null : value;
              setError("");
              try {
                await post("/api/app/ratings", { recipeId, score: next });
                setCurrent(next);
                router.refresh();
              } catch (err) {
                setError(err instanceof Error ? err.message : "That didn't work.");
              }
            }}
          >
            {SCORE_LABEL[value]}
          </button>
        ))}
      </div>
      {error ? <p className="error">{error}</p> : null}
    </div>
  );
}

export function RecipeDecision({ id }: { id: number }) {
  const router = useRouter();
  const [error, setError] = useState("");
  return (
    <div className="row">
      <button
        className="good"
        type="button"
        onClick={async () => {
          try {
            await post(`/api/app/recipes/${id}/decision`, { approve: true, status: "would_like" });
            router.refresh();
          } catch (err) {
            setError(err instanceof Error ? err.message : "That didn't work.");
          }
        }}
      >
        Add to the library
      </button>
      <button
        className="no"
        type="button"
        onClick={async () => {
          try {
            await post(`/api/app/recipes/${id}/decision`, { approve: false });
            router.refresh();
          } catch (err) {
            setError(err instanceof Error ? err.message : "That didn't work.");
          }
        }}
      >
        Drop it
      </button>
      {error ? <p className="error">{error}</p> : null}
    </div>
  );
}

export function AllowlistForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState("adult");
  const [error, setError] = useState("");
  return (
    <form
      className="card"
      onSubmit={async (event) => {
        event.preventDefault();
        setError("");
        try {
          await post("/api/app/allowlist", { email, name, role });
          setEmail("");
          setName("");
          router.refresh();
        } catch (err) {
          setError(err instanceof Error ? err.message : "That didn't work.");
        }
      }}
    >
      <label className="field">
        <span>Name</span>
        <input value={name} onChange={(event) => setName(event.target.value)} required />
      </label>
      <label className="field">
        <span>Email</span>
        <input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required />
      </label>
      <label className="field">
        <span>Role</span>
        <select value={role} onChange={(event) => setRole(event.target.value)}>
          <option value="owner">Owner — can approve the week</option>
          <option value="adult">Adult — recipes, ratings, suggestions</option>
          <option value="child">Child — view and rate</option>
        </select>
      </label>
      <button className="primary" type="submit">
        Save
      </button>
      {error ? <p className="error">{error}</p> : null}
    </form>
  );
}

export function RemovePerson({ email }: { email: string }) {
  const router = useRouter();
  return (
    <button
      className="ghost"
      type="button"
      onClick={async () => {
        await fetch(`/api/app/allowlist?email=${encodeURIComponent(email)}`, { method: "DELETE" });
        router.refresh();
      }}
    >
      Remove
    </button>
  );
}

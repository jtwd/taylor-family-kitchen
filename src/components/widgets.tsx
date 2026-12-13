"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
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

export function SignInForm({ allowPreview = false }: { allowPreview?: boolean }) {
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [tone, setTone] = useState<"ok" | "error">("ok");
  const [link, setLink] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  return (
    <form
      onSubmit={async (event) => {
        event.preventDefault();
        setPending(true);
        setMessage("");
        setTone("ok");
        setLink(null);
        const result = await authClient.signIn.magicLink({
          email,
          callbackURL: "/",
          errorCallbackURL: "/sign-in?error=1",
        });
        setPending(false);
        if (result.error) {
          setTone("error");
          setMessage(result.error.message || "That email isn't on the family list.");
          return;
        }
        if (allowPreview) {
          const preview = await fetch(`/api/dev/sign-in-link?email=${encodeURIComponent(email)}`);
          if (preview.ok) {
            const data = (await preview.json()) as { url?: string };
            if (data.url) {
              setLink(data.url);
              setMessage("Local sign-in is on, so the link is here as well as in the server log.");
              return;
            }
          }
        }
        setMessage("Check your email for the sign-in link. It expires in 15 minutes.");
      }}
    >
      <label className="field">
        <span>Email</span>
        <input
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="you@example.com"
        />
      </label>
      <button className="primary" type="submit" disabled={pending}>
        {pending ? "Sending…" : "Email me a sign-in link"}
      </button>
      {message ? <p className={tone === "error" ? "error" : "muted"}>{message}</p> : null}
      {link ? (
        <p>
          <a className="primary" href={link}>
            Open the sign-in link
          </a>
        </p>
      ) : null}
    </form>
  );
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

export function TweakList({
  tweaks,
  canDecide,
}: {
  tweaks: { id: number; body: string; decision: string }[];
  canDecide: boolean;
}) {
  const router = useRouter();
  return (
    <div>
      {tweaks.map((tweak) => (
        <article key={tweak.id} className="card">
          <p>{tweak.body}</p>
          <p className="muted">
            {tweak.decision === "pending" ? "Not decided yet" : tweak.decision === "accepted" ? "Accepted" : "Refused"}
          </p>
          {canDecide ? (
            <div className="row">
              <button
                className="good"
                type="button"
                onClick={async () => {
                  await post(`/api/app/tweaks/${tweak.id}`, { decision: "accepted" });
                  router.refresh();
                }}
              >
                He'll eat this
              </button>
              <button
                className="no"
                type="button"
                onClick={async () => {
                  await post(`/api/app/tweaks/${tweak.id}`, { decision: "refused" });
                  router.refresh();
                }}
              >
                He won't
              </button>
            </div>
          ) : null}
        </article>
      ))}
    </div>
  );
}

export function GroceryList({
  planId,
  lines,
  canTick,
}: {
  planId: number;
  canTick: boolean;
  lines: { key: string; item: string; unit: string; quantity: string; recipes: string[]; checked: boolean }[];
}) {
  const router = useRouter();
  return (
    <div>
      {lines.map((line) => (
        <label key={line.key} className="check">
          <input
            type="checkbox"
            checked={line.checked}
            disabled={!canTick}
            onChange={async (event) => {
              await post("/api/app/grocery", { planId, itemKey: line.key, checked: event.target.checked });
              router.refresh();
            }}
          />
          <span>
            <strong>
              {line.quantity} {line.unit}
            </strong>{" "}
            {line.item}
            <br />
            <span className="muted">{line.recipes.join(", ")}</span>
          </span>
        </label>
      ))}
    </div>
  );
}

export function SuggestionForm({ planId, slots }: { planId: number; slots: { id: number; label: string }[] }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [slotId, setSlotId] = useState("");
  const [error, setError] = useState("");
  return (
    <form
      className="card"
      onSubmit={async (event) => {
        event.preventDefault();
        setError("");
        try {
          await post(`/api/app/plans/${planId}/suggestions`, {
            body,
            slotId: slotId ? Number(slotId) : null,
          });
          setBody("");
          router.refresh();
        } catch (err) {
          setError(err instanceof Error ? err.message : "That didn't work.");
        }
      }}
    >
      <label className="field">
        <span>Suggest a change</span>
        <textarea value={body} onChange={(event) => setBody(event.target.value)} required />
      </label>
      <label className="field">
        <span>Which meal, if it's a specific one</span>
        <select value={slotId} onChange={(event) => setSlotId(event.target.value)}>
          <option value="">The week in general</option>
          {slots.map((slot) => (
            <option key={slot.id} value={slot.id}>
              {slot.label}
            </option>
          ))}
        </select>
      </label>
      <button className="primary" type="submit">
        Send to James
      </button>
      {error ? <p className="error">{error}</p> : null}
    </form>
  );
}

export function SuggestionDecisions({ items }: { items: { id: number; body: string; author: string; status: string }[] }) {
  const router = useRouter();
  return (
    <div>
      {items.map((item) => (
        <article key={item.id} className="card">
          <p>
            <strong>{item.author}</strong> · {item.status}
          </p>
          <p>{item.body}</p>
          {item.status === "pending" ? (
            <div className="row">
              <button
                className="good"
                type="button"
                onClick={async () => {
                  await post(`/api/app/suggestions/${item.id}`, { accept: true });
                  router.refresh();
                }}
              >
                Accept
              </button>
              <button
                className="no"
                type="button"
                onClick={async () => {
                  await post(`/api/app/suggestions/${item.id}`, { accept: false });
                  router.refresh();
                }}
              >
                Reject
              </button>
            </div>
          ) : null}
        </article>
      ))}
    </div>
  );
}

export function PlanActions({
  planId,
  status,
  pending,
  role,
}: {
  planId: number;
  status: string;
  pending: number;
  role: string;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  if (role !== "owner") return null;
  return (
    <div className="row" style={{ marginTop: 12 }}>
      {status !== "approved" ? (
        <button
          className="primary"
          type="button"
          disabled={pending > 0}
          onClick={async () => {
            setError("");
            try {
              await post(`/api/app/plans/${planId}/approve`);
              router.refresh();
            } catch (err) {
              setError(err instanceof Error ? err.message : "That didn't work.");
            }
          }}
        >
          {pending > 0 ? "Decide the changes first" : "Approve this week"}
        </button>
      ) : (
        <button
          className="ghost"
          type="button"
          onClick={async () => {
            await post(`/api/app/plans/${planId}/reopen`);
            router.refresh();
          }}
        >
          Reopen as a draft
        </button>
      )}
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

export function NewWeekForm() {
  const router = useRouter();
  const [weekStart, setWeekStart] = useState("");
  const [error, setError] = useState("");
  return (
    <form
      className="card"
      onSubmit={async (event) => {
        event.preventDefault();
        setError("");
        try {
          await post("/api/app/plans", { weekStart, status: "draft" });
          router.push(`/week/${weekStart}`);
        } catch (err) {
          setError(err instanceof Error ? err.message : "That didn't work.");
        }
      }}
    >
      <label className="field">
        <span>Start a draft week (a Monday)</span>
        <input type="date" required value={weekStart} onChange={(event) => setWeekStart(event.target.value)} />
      </label>
      <button className="ghost" type="submit">
        Create draft
      </button>
      {error ? <p className="error">{error}</p> : null}
    </form>
  );
}

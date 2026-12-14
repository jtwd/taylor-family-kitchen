"use client";

import { useRouter } from "next/navigation";
import { CalendarPlus, Check, CircleCheck, RotateCcw, Send, X } from "lucide-react";
import { useRef, useState } from "react";
import { isMonday } from "@/lib/weeks";
import { ActionGroup } from "../action-group";
import { Button, Feedback } from "../ui";
import { request, useAction } from "../use-action";

export function NewWeekForm({ week }: { week: string }) {
  const action = useAction();
  const router = useRouter();
  const [date, setDate] = useState(week);
  const [invalid, setInvalid] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  return (
    <form className="draft-form" onSubmit={event => {
      event.preventDefault();
      if (!isMonday(date)) {
        setInvalid(true);
        input.current?.focus();
        return;
      }
      const dialog = event.currentTarget.closest("dialog");
      action.run(async () => {
        await request("/api/app/plans", { weekStart: date, status: "draft" });
        dialog?.close();
        router.push(`/week/${date}`);
        router.refresh();
      }, "Draft created.", false);
    }}>
      <div className="row">
        <label className="field">
          Week starting on Monday
          <input type="date" value={date} ref={input} required aria-invalid={invalid}
            aria-describedby={invalid ? "week-error" : undefined}
            onChange={event => { setDate(event.target.value); setInvalid(false); action.clear(); }} />
        </label>
        <Button type="submit" pending={action.pending}>
          <CalendarPlus aria-hidden="true" />{action.pending ? "Creating…" : "Create draft"}
        </Button>
      </div>
      {invalid && <p className="error-text" role="alert" id="week-error">Choose a Monday to start the week.</p>}
      <Feedback error={action.error} message={action.message} />
    </form>
  );
}

export function PlanAction({ id, reopen = false }: { id: number; reopen?: boolean }) {
  const action = useAction();
  const Icon = reopen ? RotateCcw : CircleCheck;
  return (
    <div>
      <Button className={reopen ? "secondary" : ""} pending={action.pending} onClick={event => {
        const dialog = event.currentTarget.closest("dialog");
        action.run(async () => {
          await request(`/api/app/plans/${id}/${reopen ? "reopen" : "approve"}`);
          dialog?.close();
        });
      }}>
        <Icon aria-hidden="true" />
        {reopen ? (action.pending ? "Reopening…" : "Reopen as a draft") : (action.pending ? "Approving…" : "Approve this week")}
      </Button>
      <Feedback error={action.error} />
    </div>
  );
}

export function SuggestionForm({ planId, slots }: { planId: number; slots: { id: number; label: string }[] }) {
  const action = useAction();
  return (
    <form className="panel flow suggestion-form" onSubmit={event => {
      event.preventDefault();
      const form = event.currentTarget;
      const data = new FormData(form);
      action.run(async () => {
        await request(`/api/app/plans/${planId}/suggestions`, {
          body: data.get("body"), slotId: data.get("slotId") ? Number(data.get("slotId")) : null,
        });
        form.reset();
      }, "Suggestion sent to James.");
    }}>
      <label className="field">
        Which meal?
        <select name="slotId" disabled={action.pending}>
          <option value="">The whole week</option>
          {slots.map(slot => <option value={slot.id} key={slot.id}>{slot.label}</option>)}
        </select>
      </label>
      <label className="field">
        Suggest a change
        <textarea name="body" required readOnly={action.pending} />
      </label>
      <Button type="submit" pending={action.pending}>
        <Send aria-hidden="true" />{action.pending ? "Sending…" : "Send to James"}
      </Button>
      <Feedback error={action.error} message={action.message} />
    </form>
  );
}

type Suggestion = { id: number; author: string; body: string; status: string; meal?: string | null };

export function Suggestions({ items, canDecide }: { items: Suggestion[]; canDecide: boolean }) {
  if (!items.length) return <p className="muted">No changes suggested yet.</p>;
  return <ActionGroup><ul role="list">{items.map(item => <li key={item.id} className="review-item">
    <div className="flow">
      <p><strong>{item.author}</strong> · {item.meal || "Whole week"}</p>
      <p className="prose">{item.body}</p>
    </div>
    {canDecide && item.status === "pending" ? <SuggestionDecision id={item.id} /> : (
      <span className={item.status === "pending" ? "status pending" : "status"}>
        {item.status === "pending" ? "Waiting for James" : item.status === "accepted" ? "Accepted" : "Rejected"}
      </span>
    )}
  </li>)}</ul></ActionGroup>;
}

export function SuggestionDecision({ id }: { id: number }) {
  const action = useAction();
  function decide(accept: boolean) {
    action.run(() => request(`/api/app/suggestions/${id}`, { accept }),
      accept ? "Suggestion accepted." : "Suggestion rejected.");
  }
  return (
    <div>
      <div className="row">
        <Button onClick={() => decide(true)} disabled={action.pending}><Check aria-hidden="true" />Accept</Button>
        <Button className="secondary" onClick={() => decide(false)} disabled={action.pending}><X aria-hidden="true" />Reject</Button>
      </div>
      <Feedback pending={action.pending} error={action.error} message={action.pending ? "Saving decision…" : ""} />
    </div>
  );
}

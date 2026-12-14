"use client";

import { Check, X } from "lucide-react";
import { Button, Feedback } from "../ui";
import { request, useAction } from "../use-action";

export function TweakDecision({ id, decision, canDecide }: { id: number; decision: string; canDecide: boolean }) {
  const action = useAction();
  function decide(next: string) {
    action.run(() => request(`/api/app/tweaks/${id}`, { decision: next }));
  }
  return (
    <div>
      <div className="row">
        {canDecide && <>
          <Button className={decision === "accepted" ? "" : "secondary"} aria-pressed={decision === "accepted"}
            disabled={action.pending || decision === "accepted"} onClick={() => decide("accepted")}>
            <Check aria-hidden="true" />He’ll eat this
          </Button>
          <Button className={decision === "refused" ? "" : "secondary"} aria-pressed={decision === "refused"}
            disabled={action.pending || decision === "refused"} onClick={() => decide("refused")}>
            <X aria-hidden="true" />He won’t
          </Button>
          {decision !== "pending" && <button className="text-link" type="button"
            onClick={() => decide("pending")} disabled={action.pending}>Reset</button>}
        </>}
        <p className="status" role="status">
          {action.pending ? "Saving…" : decision === "accepted" ? "Accepted" : decision === "refused" ? "Refused" : "Undecided"}
        </p>
      </div>
      <Feedback error={action.error} />
    </div>
  );
}

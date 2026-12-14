"use client";

import { Calculator, Check } from "lucide-react";
import { SCORE_LABEL } from "@/lib/types";
import { Button, Feedback } from "./ui";
import { request, useAction } from "./use-action";

export function Estimate({ id }: { id: number }) {
  const action = useAction();
  return (
    <div className="flow">
      <p className="hint">Estimates fill gaps without replacing any saved figures.</p>
      <Button className="secondary" pending={action.pending}
        onClick={() => action.run(() => request(`/api/app/recipes/${id}/estimate`), "Nutrition updated.")}>
        <Calculator aria-hidden="true" />{action.pending ? "Estimating…" : "Estimate missing nutrients"}
      </Button>
      <Feedback error={action.error} message={action.message} />
    </div>
  );
}

export function RatingButtons({ recipeId, score }: { recipeId: number; score: number | null }) {
  const action = useAction();
  return (
    <fieldset className="rating-control" aria-describedby="rating-hint">
      <legend>Your rating</legend>
      <p className="hint" id="rating-hint">Select your rating again to clear it.</p>
      <div className="scores">
        {[1, 2, 3, 0].map(value => {
          const selected = score === value;
          return (
            <Button key={value} aria-pressed={selected} className={selected ? "" : "secondary"}
              aria-disabled={action.pending || undefined}
              onClick={() => action.run(
                () => request("/api/app/ratings", { recipeId, score: selected ? null : value }),
                selected ? "Rating cleared." : `Rating saved. ${SCORE_LABEL[value]}`,
              )}>
              {selected && <Check aria-hidden="true" />}{SCORE_LABEL[value]}
            </Button>
          );
        })}
      </div>
      <Feedback pending={action.pending} error={action.error} message={action.pending ? "Saving rating…" : action.message} />
    </fieldset>
  );
}

export function RecipeDecision({ id }: { id: number }) {
  const action = useAction();
  function decide(approve: boolean) {
    action.run(() => request(`/api/app/recipes/${id}/decision`, {
      approve, status: approve ? "would_like" : undefined,
    }), approve ? "Recipe added to the library." : "Recipe marked as dropped.");
  }
  return (
    <div>
      <div className="row">
        <Button onClick={() => decide(true)} disabled={action.pending}>Add to library</Button>
        <Button className="secondary" disabled={action.pending} onClick={() => decide(false)}>
          Mark as dropped
        </Button>
      </div>
      <Feedback pending={action.pending} error={action.error} message={action.pending ? "Saving decision…" : ""} />
    </div>
  );
}

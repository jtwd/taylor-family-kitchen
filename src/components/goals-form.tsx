"use client";

import { useId, useState, type FormEvent } from "react";
import type { Bound, NutritionGoal } from "@/lib/goals";
import { Field } from "./field";
import { Button, Feedback } from "./ui";
import { request, useAction } from "./use-action";

export type GoalEditor = NutritionGoal & { userId: string; name: string; unsaved: boolean };

const FIELDS: { name: keyof NutritionGoal; bound: keyof NutritionGoal; label: string; unit: string }[] = [
  { name: "kcal", bound: "kcalBound", label: "Energy", unit: "kcal" },
  { name: "proteinG", bound: "proteinBound", label: "Protein", unit: "g" },
  { name: "carbsG", bound: "carbsBound", label: "Carbohydrate", unit: "g" },
  { name: "fatG", bound: "fatBound", label: "Fat", unit: "g" },
  { name: "fibreG", bound: "fibreBound", label: "Fibre", unit: "g" },
  { name: "sugarsG", bound: "sugarsBound", label: "Sugars", unit: "g" },
  { name: "saltG", bound: "saltBound", label: "Salt", unit: "g" },
];

function boundWord(bound: Bound) {
  if (bound === "min") return "at least";
  if (bound === "max") return "up to";
  return "about";
}

export function GoalsEditor({ people }: { people: GoalEditor[] }) {
  return (
    <div className="goal-list">
      {people.map((person) => <PersonGoals key={person.userId} person={person} />)}
    </div>
  );
}

function PersonGoals({ person }: { person: GoalEditor }) {
  const action = useAction();
  const [invalid, setInvalid] = useState("");
  const formId = useId();
  const sugarLabel = person.sugarsLabel === "Sugars" ? "Sugars" : person.sugarsLabel;

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const body: Record<string, unknown> = { userId: person.userId };
    for (const field of FIELDS) {
      const text = String(data.get(field.name) ?? "").trim();
      if (!text) {
        body[field.name] = null;
        continue;
      }
      const value = Number(text);
      if (!Number.isFinite(value) || value < 0) {
        setInvalid(`Enter ${field.label.toLowerCase()} as a number, or leave it blank.`);
        return;
      }
      body[field.name] = value;
    }
    setInvalid("");
    action.run(
      () => request("/api/app/goals", body),
      `Saved ${person.name}’s daily goals.`,
    );
  }

  return (
    <form className="goal-card" onSubmit={save} onChange={() => { setInvalid(""); action.clear(); }}>
      <div className="goal-heading">
        <h3>{person.name}</h3>
        <p className="hint">{person.unsaved ? "Recommended figures, not saved yet." : person.sourceNote}</p>
      </div>
      <div className="goal-grid">
        {FIELDS.map((field) => {
          const bound = person[field.bound];
          const current = person[field.name];
          const label = field.name === "sugarsG" ? sugarLabel : field.label;
          return (
            <Field
              key={field.name}
              name={field.name}
              id={`${formId}-${field.name}`}
              label={`${label} (${typeof bound === "string" ? boundWord(bound as Bound) : "about"}, ${field.unit})`}
              inputMode="decimal"
              defaultValue={typeof current === "number" ? String(current) : ""}
              autoComplete="off"
            />
          );
        })}
      </div>
      <div>
        <Button type="submit" pending={action.pending}>{action.pending ? "Saving…" : `Save ${person.name}`}</Button>
        <Feedback error={invalid || action.error} message={action.message} />
      </div>
    </form>
  );
}

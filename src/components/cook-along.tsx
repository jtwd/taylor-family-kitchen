"use client";

import { useState, type ReactNode } from "react";
import type { Ingredient } from "@/lib/types";

function Checklist({ title, items, numbered = false }: {
  title: string;
  items: ReactNode[];
  numbered?: boolean;
}) {
  const [done, setDone] = useState(new Set<number>());
  const List = numbered ? "ol" : "ul";
  return (
    <section id={title.toLowerCase()} tabIndex={-1} className="checklist">
      <header className="section-heading">
        <h2>{title}</h2>
        {items.length > 0 && <span role="status" className="hint">{done.size} of {items.length} {numbered ? "done" : "ready"}</span>}
      </header>
      {!items.length && <p className="muted">No {numbered ? "steps" : "ingredients"} recorded yet.</p>}
      {items.length > 0 && <List role="list">
        {items.map((item, index) => (
          <li key={index}>
            <label>
              {numbered && <span className="step-number"><span className="sr-only">Step </span>{index + 1}</span>}
              <input type="checkbox" checked={done.has(index)} onChange={event => {
                const checked = event.target.checked;
                setDone(current => {
                  const next = new Set(current);
                  if (checked) next.add(index);
                  else next.delete(index);
                  return next;
                });
              }} />
              <span className="check-copy">{item}</span>
            </label>
          </li>
        ))}
      </List>}
      {items.length > 0 && (
        <button type="button" className="text-link" disabled={!done.size}
          onClick={() => setDone(new Set())}>Reset {numbered ? "steps" : "ingredients"}</button>
      )}
    </section>
  );
}

export function CookAlong({ ingredients, steps }: { ingredients: Ingredient[]; steps: string[] }) {
  return (
    <div className="cooking">
      <Checklist title="Ingredients" items={ingredients.map(({ quantity, unit, item }) => (
        <span key={item}>{(quantity || unit) && <strong>{[quantity, unit].filter(Boolean).join(" ")} </strong>}{item}</span>
      ))} />
      <Checklist title="Method" numbered items={steps} />
    </div>
  );
}

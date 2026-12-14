"use client";

import { Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import type { Ingredient } from "@/lib/types";
import type { Problems } from "@/lib/recipe-form";
import { Field } from "./field";
import { Button } from "./ui";

export function IngredientRows({ initial = [], errors, onRemove }: {
  initial?: Ingredient[];
  errors: Problems;
  onRemove: (id: number) => void;
}) {
  const [rows, setRows] = useState(() => initial.length ? initial.map((_, i) => i) : [0]);
  const [message, setMessage] = useState("");
  const nextId = useRef(rows.length);
  const addButton = useRef<HTMLDivElement>(null);

  function add() {
    const id = nextId.current++;
    setRows([...rows, id]);
    setMessage(`Ingredient ${rows.length + 1} added.`);
    requestAnimationFrame(() => document.getElementById(`item-${id}`)?.focus());
  }

  function remove(id: number, index: number) {
    const remaining = rows.filter(value => value !== id);
    setRows(remaining);
    onRemove(id);
    setMessage(`Ingredient ${index + 1} removed.`);
    const target = remaining[index] ?? remaining[index - 1];
    requestAnimationFrame(() => {
      if (target != null) document.getElementById(`item-${target}`)?.focus();
      else addButton.current?.querySelector("button")?.focus();
    });
  }

  return (
    <section className="form-section" id="ingredients" tabIndex={-1}>
      <h2>Ingredients</h2>
      <p className="hint">Add one ingredient per row. Quantities can include fractions.</p>
      <div className="ingredient-rows">
        {rows.map((id, index) => (
          <fieldset key={id} className="ingredient-row">
            <legend className="sr-only">Ingredient {index + 1}</legend>
            <input type="hidden" name="row" value={id} />
            <Field name={`item-${id}`} label="Ingredient" defaultValue={initial[id]?.item}
              error={errors[`item-${id}`]} />
            <Field name={`quantity-${id}`} label="Quantity" defaultValue={initial[id]?.quantity}
              error={errors[`quantity-${id}`]} />
            <Field name={`unit-${id}`} label="Unit" defaultValue={initial[id]?.unit}
              error={errors[`unit-${id}`]} />
            <button className="icon-button remove-row" aria-label={`Remove ingredient ${index + 1}`}
              type="button" onClick={() => remove(id, index)}>
              <Trash2 aria-hidden="true" />
            </button>
          </fieldset>
        ))}
      </div>
      <div ref={addButton}>
        <Button className="secondary" onClick={add}><Plus aria-hidden="true" />Add ingredient</Button>
        <p role="status" className="sr-only">{message}</p>
      </div>
    </section>
  );
}

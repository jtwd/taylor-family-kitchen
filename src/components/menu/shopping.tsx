"use client";

import { CheckCheck, ShoppingBasket } from "lucide-react";
import { useRouter } from "next/navigation";
import { useOptimistic, useRef, useState, useTransition } from "react";
import type { Plan } from "@/lib/menu";
import { Disclosure, EmptyState, Feedback } from "../ui";
import { errorText, request } from "../use-action";

type Line = Plan["grocery"][number];

function groupItems(lines: Line[], byRecipe: boolean) {
  if (!byRecipe) return [["All ingredients", lines]] as const;
  const groups = new Map<string, Line[]>();
  for (const line of lines) {
    const name = line.recipes.length === 1 ? line.recipes[0] : "For several recipes";
    const group = groups.get(name) ?? [];
    group.push(line);
    groups.set(name, group);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b, "en-GB"));
}

export function Shopping({ planId, lines, canTick, note }: {
  planId: number;
  lines: Line[];
  canTick: boolean;
  note: string | null;
}) {
  const router = useRouter();
  const [byRecipe, setByRecipe] = useState(true);
  const [hideBought, setHideBought] = useState(false);
  const [saving, startTransition] = useTransition();
  const [pending, mark] = useOptimistic(new Map<string, boolean>(), (changes, update: { key: string; checked: boolean }) =>
    new Map(changes).set(update.key, update.checked)
  );
  const [error, setError] = useState("");
  const filter = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const items = lines.map(line => ({ ...line, checked: pending.get(line.key) ?? line.checked }));
  const count = items.filter(line => line.checked).length;
  const remaining = saving ? "Saving…" : `${lines.length - count} left`;
  const shown = hideBought ? items.filter(line => !line.checked) : items;

  function toggle(input: HTMLInputElement, line: Line) {
    const checked = input.checked;
    if (hideBought && checked) {
      // The focused item will disappear. Keep the shopper at the next available item.
      const controls = [...(list.current?.querySelectorAll<HTMLInputElement>("input[type=checkbox]") ?? [])];
      const index = controls.indexOf(input);
      (controls[index + 1] ?? controls[index - 1] ?? filter.current)?.focus();
    }
    setError("");
    startTransition(async () => {
      mark({ key: line.key, checked });
      try {
        await request("/api/app/grocery", { planId, itemKey: line.key, checked });
        router.refresh();
      } catch (reason) {
        setError(`Couldn’t update ${line.item}. ${errorText(reason)}`);
      }
    });
  }

  return (
    <section className="menu-section shopping" id="shopping">
      <div className="section-heading">
        <h2>Shopping list</h2>
        <span className="status" role="status">
          {lines.length ? `${count} of ${lines.length} bought · ${remaining}` : "No items"}
        </span>
      </div>
      {lines.length ? (
        <>
          <progress aria-label="Shopping progress" value={count} max={lines.length} />
          <div className="shopping-controls">
            <label className="row">
              <span>Show</span>
              <select value={byRecipe ? "group" : "az"} onChange={e => setByRecipe(e.target.value === "group")}>
                <option value="group">By recipe</option>
                <option value="az">A to Z</option>
              </select>
            </label>
            <label className="row">
              <input type="checkbox" ref={filter} checked={hideBought} onChange={event => setHideBought(event.target.checked)} />
              Hide bought items
            </label>
          </div>
          {!canTick && <p className="hint">James and Carla can tick off the shopping.</p>}
          <Feedback error={error} />
          <div ref={list} className="shopping-groups" aria-busy={saving}>
            {groupItems(shown, byRecipe).map(([title, group]) => (
              <section key={title}>
                <h3>{title}</h3>
                <ul role="list">
                  {group.map(line => (
                    <li key={line.key}>
                      <label className="shop-item">
                        <input type="checkbox" checked={line.checked} disabled={!canTick}
                          aria-disabled={pending.has(line.key) || undefined}
                          onChange={event => { if (!pending.has(line.key)) toggle(event.target, line); }} />
                        <span>
                          <span className="shop-name">
                            {line.quantity !== "some" && <strong>{line.quantity} </strong>}
                            {line.unit && <strong>{line.unit} </strong>}{line.item}
                          </span>
                          {(!byRecipe || line.recipes.length > 1) && <span className="hint">{line.recipes.join(", ")}</span>}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {!shown.length && <EmptyState icon={<CheckCheck aria-hidden="true" />} title="Shopping complete">
              <p>All items are ticked. Uncheck “Hide bought items” to see them again.</p>
            </EmptyState>}
          </div>
          <p className="hint measure">Each recipe counts once, including when it makes leftovers. Meals without a saved recipe aren’t on this list.</p>
        </>
      ) : (
        <EmptyState icon={<ShoppingBasket aria-hidden="true" />} title="Your list is empty">
          <p>Ingredients will appear here when recipes are included in this week’s menu.</p>
        </EmptyState>
      )}
      {note && <Disclosure label="Asda order from the picture deck"><p className="prose">{note}</p></Disclosure>}
    </section>
  );
}

import type { Plan } from "@/lib/menu";
import { Disclosure } from "../ui";
import { TweakDecision } from "./tweak-decision";

export function FamilyNotes({ plan, canDecide }: { plan: Plan; canDecide: boolean }) {
  return (
    <section id="edward" className="menu-section narrow">
      <h2>For Edward</h2>
      {plan.tweaks.length ? (
        <>
          <h3>Will he eat these?</h3>
          <ul role="list">
            {plan.tweaks.map(tweak => (
              <li className="tweak-item flow" key={tweak.id}>
                <p>{tweak.body}</p>
                <TweakDecision id={tweak.id} decision={tweak.decision} canDecide={canDecide} />
              </li>
            ))}
          </ul>
        </>
      ) : <p className="muted">No changes for Edward this week.</p>}
      {plan.nutritionNotes && <div className="flow">
        <h3>Nutrition notes</h3>
        <p className="prose">{plan.nutritionNotes}</p>
      </div>}
      {plan.deckFigures && <Disclosure label="Figures from the deck"><p className="prose">{plan.deckFigures}</p></Disclosure>}
    </section>
  );
}

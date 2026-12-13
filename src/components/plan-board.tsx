import Link from "next/link";
import {
  GroceryList,
  NewWeekForm,
  PlanActions,
  SuggestionDecisions,
  SuggestionForm,
  TweakList,
} from "@/components/widgets";
import { MEAL_LABEL, PLAN_LABEL, type Meal } from "@/lib/types";
import { addDays, formatDay, formatWeek } from "@/lib/weeks";
import type { findHomePlan } from "@/lib/service";

type Plan = NonNullable<Awaited<ReturnType<typeof findHomePlan>>>;

const MEAL_ORDER: Meal[] = ["breakfast", "lunch", "dinner"];

export function PlanBoard({ plan, role }: { plan: Plan; role: string }) {
  const slots = plan.days.flatMap((day) => day.slots);
  const dinnerOf = (dayIndex: number) =>
    plan.days.find((day) => day.dayIndex === dayIndex)?.slots.find((slot) => slot.meal === "dinner");
  return (
    <>
      <section className="hero">
        {plan.heroMediaId ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`/api/media/${plan.heroMediaId}`} alt="" />
        ) : (
          <div className="swatch" style={{ width: "100%", height: 180, background: "#c2542a" }} />
        )}
        <div className="hero-card">
          <p className="kicker">
            {plan.relation}
            {plan.edwardWeek ? " · Edward week" : " · Edward is away"}
          </p>
          <h1>w/c {formatWeek(plan.weekStart)}</h1>
          <div className="pills">
            <span className={`pill ${plan.status}`}>{PLAN_LABEL[plan.status as keyof typeof PLAN_LABEL] ?? plan.status}</span>
            {plan.approvedByName ? <span className="pill">Approved by {plan.approvedByName}</span> : null}
            {plan.edwardWeek ? <span className="pill edward">Edward is here</span> : null}
          </div>
          <p className="muted" style={{ marginBottom: 0 }}>
            <Link href={`/week/${addDays(plan.weekStart, -7)}`}>Previous</Link>
            {" · "}
            <Link href={`/week/${addDays(plan.weekStart, 7)}`}>Next</Link>
          </p>
          {plan.heroCredit ? <p className="credit">{plan.heroCredit}</p> : null}
          <PlanActions planId={plan.id} status={plan.status} pending={plan.pendingSuggestions} role={role} />
        </div>
      </section>

      <nav className="jump" aria-label="On this plan">
        <a href="#meals">Meals</a>
        <a href="#shopping">Shopping</a>
        <a href="#edward">Edward</a>
      </nav>

      <section id="meals">
        {plan.days.map((day) => {
          const date = addDays(plan.weekStart, day.dayIndex);
          const dinner = dinnerOf(day.dayIndex);
          const photo = dinner?.mediaId;
          return (
            <article className="day" key={day.dayIndex}>
              {photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/media/${photo}`} alt="" />
              ) : null}
              <div className="day-body">
                <p className="kicker">
                  {formatDay(date)}
                  {day.training ? ` · ${day.training}` : ""}
                </p>
                <h2>
                  {dinner?.recipeId ? (
                    <Link href={`/recipes/${dinner.recipeId}`}>{dinner.title || "Dinner"}</Link>
                  ) : (
                    dinner?.title || "Nothing written down"
                  )}
                </h2>
                {day.jamesKcal != null ? (
                  <p className="target">
                    {day.jamesKcal.toLocaleString("en-GB")} / 2,300 kcal · {day.jamesProteinG} / 160 g protein
                    {day.jamesFibreG != null ? ` · ${day.jamesFibreG} g fibre` : ""}
                  </p>
                ) : null}
                <ul className="meals">
                  {MEAL_ORDER.map((meal) => {
                    const slot = day.slots.find((item) => item.meal === meal);
                    if (!slot) return null;
                    return (
                      <li key={slot.id}>
                        <b>{MEAL_LABEL[meal]}</b>
                        <div>
                          {slot.recipeId ? (
                            <Link href={`/recipes/${slot.recipeId}`}>{slot.title}</Link>
                          ) : (
                            slot.title || "—"
                          )}
                          {slot.kcal != null ? (
                            <span className="muted">
                              {" "}
                              · {slot.kcal.toLocaleString("en-GB")} kcal
                              {slot.proteinG != null ? `, ${slot.proteinG} g protein` : ""}
                            </span>
                          ) : null}
                          {slot.notes ? <div className="muted">{slot.notes}</div> : null}
                          <div className="badges">
                            {slot.edwardAtSchool ? <span className="badge">Edward eats at school</span> : null}
                            {slot.carlaPreppedNightBefore ? (
                              <span className="badge">Carla's lunch, prepped the night before</span>
                            ) : null}
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
                {day.prepNote ? <p className="prep">{day.prepNote}</p> : null}
                {dinner?.photoCredit ? <p className="credit">{dinner.photoCredit}</p> : null}
              </div>
            </article>
          );
        })}
        {role === "owner" || role === "adult" ? (
          plan.status !== "approved" ? (
            <SuggestionForm
              planId={plan.id}
              slots={slots.map((slot) => ({
                id: slot.id,
                label: `${formatDay(addDays(plan.weekStart, slot.dayIndex))} ${slot.meal}`,
              }))}
            />
          ) : null
        ) : null}
        {plan.suggestions.length ? (
          <div className="section">
            <h2>Suggested changes</h2>
            {role === "owner" ? (
              <SuggestionDecisions items={plan.suggestions} />
            ) : (
              plan.suggestions.map((item) => (
                <article key={item.id} className="card">
                  <p>
                    <strong>{item.author}</strong> · {item.status}
                  </p>
                  <p>{item.body}</p>
                </article>
              ))
            )}
          </div>
        ) : null}
      </section>

      <section id="shopping" className="section">
        <h2>Shopping list</h2>
        <p className="muted">
          Built from the recipes on this plan, each recipe counted once. Breakfasts that aren't a saved recipe, and
          leftover lunches, are not added again.
        </p>
        <div className="card">
          <GroceryList planId={plan.id} lines={plan.grocery} canTick={role !== "child"} />
        </div>
        {plan.shopNote ? (
          <details className="card">
            <summary>Asda order from the picture deck</summary>
            <p style={{ whiteSpace: "pre-wrap" }}>{plan.shopNote}</p>
          </details>
        ) : null}
      </section>

      <section id="edward" className="section">
        <h2>Changes for Edward — will he eat these?</h2>
        {plan.nutritionNotes ? <p>{plan.nutritionNotes}</p> : <p className="muted">No nutrition note on this week.</p>}
        <TweakList tweaks={plan.tweaks} canDecide={role !== "child"} />
        {plan.deckFigures ? (
          <details className="card">
            <summary>Figures from the deck</summary>
            <p style={{ whiteSpace: "pre-wrap" }}>{plan.deckFigures}</p>
          </details>
        ) : null}
      </section>

      {role !== "child" ? (
        <div className="section">
          <NewWeekForm />
        </div>
      ) : null}
    </>
  );
}

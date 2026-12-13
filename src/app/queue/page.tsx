import Link from "next/link";
import { RecipeDecision } from "@/components/widgets";
import { pageActor, queueData } from "@/lib/service";
import { PLAN_LABEL, type PlanStatus } from "@/lib/types";
import { formatWeek } from "@/lib/weeks";

export default async function QueuePage() {
  const actor = await pageActor();
  if (actor.role === "child") {
    return (
      <main>
        <h1>Approval queue</h1>
        <p>You can look at the plan and rate meals.</p>
      </main>
    );
  }
  const queue = await queueData(actor);
  return (
    <main>
      <h1 className="display" style={{ fontSize: "2.4rem" }}>
        Approval queue
      </h1>
      <section>
        <h2>Recipes proposed by Chef</h2>
        {queue.proposed.length === 0 ? <p className="muted">Nothing is waiting.</p> : null}
        {queue.proposed.map((recipe) => (
          <article key={recipe.id} className="card">
            <h3>
              <Link href={`/recipes/${recipe.id}`}>{recipe.title}</Link>
            </h3>
            {recipe.description ? <p>{recipe.description}</p> : null}
            <RecipeDecision id={recipe.id} />
          </article>
        ))}
      </section>
      <section className="section">
        <h2>Plans waiting for James</h2>
        {queue.waiting.length === 0 ? <p className="muted">No draft or proposed week.</p> : null}
        {queue.waiting.map((plan) => (
          <article key={plan.id} className="card">
            <p>
              <Link href={`/week/${plan.weekStart}`}>w/c {formatWeek(plan.weekStart)}</Link>
            </p>
            <span className={`pill ${plan.status}`}>{PLAN_LABEL[plan.status as PlanStatus]}</span>
            {actor.role === "owner" ? <p className="muted">Open the week to approve it.</p> : <p className="muted">James approves the week.</p>}
          </article>
        ))}
      </section>
      <section className="section">
        <h2>Suggested changes</h2>
        {queue.suggestions.filter((item) => item.status === "pending").length === 0 ? (
          <p className="muted">No open suggestions.</p>
        ) : null}
        {queue.suggestions
          .filter((item) => item.status === "pending")
          .map((item) => (
            <article key={item.id} className="card">
              <p>
                <strong>{item.author}</strong> on{" "}
                <Link href={`/week/${item.weekStart}`}>w/c {formatWeek(item.weekStart)}</Link>
              </p>
              <p>{item.body}</p>
              {actor.role !== "owner" ? <p className="muted">James accepts or rejects this.</p> : null}
            </article>
          ))}
      </section>
    </main>
  );
}

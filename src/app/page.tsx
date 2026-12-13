import { PlanBoard } from "@/components/plan-board";
import { NewWeekForm } from "@/components/widgets";
import { pageActor, findHomePlan } from "@/lib/service";

export default async function HomePage() {
  const actor = await pageActor();
  const plan = await findHomePlan();
  if (!plan) {
    return (
      <main>
        <h1>No meal plan yet</h1>
        <p className="muted">When Chef proposes a week, or you start a draft, it shows up here.</p>
        {actor.kind === "user" && actor.role !== "child" ? <NewWeekForm /> : null}
      </main>
    );
  }
  return (
    <main>
      <PlanBoard plan={plan} role={actor.role} />
    </main>
  );
}

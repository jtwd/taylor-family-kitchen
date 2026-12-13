import { PlanBoard } from "@/components/plan-board";
import { NewWeekForm } from "@/components/widgets";
import { HttpError } from "@/lib/access";
import { getPlanByWeek, pageActor } from "@/lib/service";
import { formatWeek } from "@/lib/weeks";

export default async function WeekPage({ params }: { params: Promise<{ week: string }> }) {
  const actor = await pageActor();
  const { week } = await params;
  let plan = null;
  try {
    plan = await getPlanByWeek(week);
  } catch (error) {
    if (error instanceof HttpError) {
      return (
        <main>
          <h1>That week doesn't start on a Monday.</h1>
        </main>
      );
    }
    throw error;
  }
  if (!plan) {
    return (
      <main>
        <h1>w/c {formatWeek(week)}</h1>
        <p className="muted">Nothing is planned for this week yet.</p>
        {actor.role !== "child" ? <NewWeekForm /> : null}
      </main>
    );
  }
  return (
    <main>
      <PlanBoard plan={plan} role={actor.role} />
    </main>
  );
}

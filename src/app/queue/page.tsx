import { ArrowRight, CalendarDays, ChefHat, CircleCheck, MessagesSquare } from "lucide-react";
import { Link } from "@/components/link";
import { ActionGroup } from "@/components/action-group";
import { SuggestionDecision } from "@/components/menu/changes";
import { PlanStatusText } from "@/components/plan-board";
import { RecipeDecision } from "@/components/recipe-actions";
import { EmptyState, PageHeading } from "@/components/ui";
import { can } from "@/lib/access";
import { weekRange } from "@/lib/menu";
import { pageActor, queueData } from "@/lib/service";

export const metadata = { title: "Approvals" };

export default async function QueuePage() {
  const actor = await pageActor();
  if (!can(actor.role, "decideRecipe")) {
    return (
      <>
        <PageHeading title="Approvals" />
        <EmptyState title="Adults review the plans">
          <p>You can see what’s on the menu and rate recipes in the library.</p>
          <Link className="button" href="/">View menu</Link>
        </EmptyState>
      </>
    );
  }
  const { proposed, waiting, suggestions } = await queueData(actor);
  const pending = suggestions.filter(item => item.status === "pending");
  const approve = can(actor.role, "approvePlan");
  const count = proposed.length + waiting.length + pending.length;
  return (
    <div className="management">
      <PageHeading title={<>For <em>review</em></>} description={approve
        ? "Review Chef’s recipes, decide on suggested changes and open a menu to approve the week."
        : "Review Chef’s recipes and suggest changes to a menu. An owner approves the week."} />
      <ActionGroup>
        {count === 0 && (
          <EmptyState icon={<CircleCheck aria-hidden="true" />} title="All caught up">
            <p>New recipes from Chef, draft menus and suggested changes will appear here.</p>
            <Link className="button secondary" href="/">View weekly menu</Link>
          </EmptyState>
        )}
        {waiting.length > 0 && (
          <section className="queue-section">
            <h2><CalendarDays aria-hidden="true" />Weekly menus</h2>
            <ul role="list">
              {waiting.map(plan => (
                <li key={plan.id}>
                  <Link className="review-week" href={`/week/${plan.weekStart}`}>
                    <span className="serif">{weekRange(plan.weekStart)}</span>
                    <PlanStatusText status={plan.status} />
                    <ArrowRight aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        {pending.length > 0 && (
          <section className="queue-section">
            <h2><MessagesSquare aria-hidden="true" />Suggested changes</h2>
            <ul role="list">
              {pending.map(item => (
                <li key={item.id} className="review-item">
                  <div>
                    <p className="hint"><strong>{item.author}</strong> · <Link href={`/week/${item.weekStart}?view=changes`}>
                      {weekRange(item.weekStart)}
                    </Link></p>
                    <p className="prose">{item.body}</p>
                  </div>
                  {can(actor.role, "resolveSuggestion")
                    ? <SuggestionDecision id={item.id} />
                    : <span className="status pending">Waiting for an owner</span>}
                </li>
              ))}
            </ul>
          </section>
        )}
        {proposed.length > 0 && (
          <section className="queue-section">
            <h2><ChefHat aria-hidden="true" />Chef’s proposals</h2>
            <ul role="list">
              {proposed.map(recipe => (
                <li key={recipe.id} className="review-item">
                  <div>
                    <h3><Link href={`/recipes/${recipe.id}`}>{recipe.title}</Link></h3>
                    {recipe.description && <p className="prose">{recipe.description}</p>}
                  </div>
                  <RecipeDecision id={recipe.id} />
                </li>
              ))}
            </ul>
          </section>
        )}
      </ActionGroup>
    </div>
  );
}

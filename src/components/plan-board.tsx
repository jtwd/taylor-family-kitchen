import { Link } from "@/components/link";
import {
  CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, CircleCheck, Clock,
  Ellipsis, MessagesSquare, ShoppingBasket, Sprout, UsersRound, Utensils,
} from "lucide-react";
import { can } from "@/lib/access";
import { menuDays, weekRange, type Plan } from "@/lib/menu";
import { PLAN_LABEL, type PlanStatus, type Role } from "@/lib/types";
import { addDays, formatDay, londonToday, mondayOnOrBefore } from "@/lib/weeks";
import { Dialog } from "./dialog";
import { EmptyState } from "./ui";
import { DailyMenu } from "./menu/day";
import { NewWeekForm, PlanAction, SuggestionForm, Suggestions } from "./menu/changes";
import { Shopping } from "./menu/shopping";
import { FamilyNotes } from "./menu/family-notes";

export type MenuQuery = { view?: string };
type Props = { plan: Plan | null; role: Role; week: string; query: MenuQuery };

function WeekNavigation({ week, view, hasPlan }: { week: string; view: string; hasPlan: boolean }) {
  const current = mondayOnOrBefore(londonToday());
  const anchor = current === week && view === "meals" && hasPlan;
  const suffix = view !== "meals" ? `?view=${view}` : "";
  return (
    <nav className="week-nav" aria-label="Choose a week">
      <div className="week-picker">
        <Link className="icon-button" href={`/week/${addDays(week, -7)}${suffix}`} aria-label="Previous week">
          <ChevronLeft aria-hidden="true" />
        </Link>
        <span>{weekRange(week)}</span>
        <Link className="icon-button" href={`/week/${addDays(week, 7)}${suffix}`} aria-label="Next week">
          <ChevronRight aria-hidden="true" />
        </Link>
      </div>
      <Link className="text-link today-link" href={anchor ? "#today" : `/week/${current}#today`}>
        <CalendarDays aria-hidden="true" />Today
      </Link>
    </nav>
  );
}

export function PlanStatusText({ status, approver }: { status: string; approver?: string | null }) {
  const approved = status === "approved";
  const Icon = approved ? CircleCheck : Clock;
  return (
    <span className={approved ? "status" : "status pending"}>
      <Icon aria-hidden="true" />{PLAN_LABEL[status as PlanStatus]}
      {approved && approver ? ` by ${approver}` : ""}
    </span>
  );
}

const sections = [
  { view: "meals", icon: Utensils, label: "Meals" },
  { view: "shopping", icon: ShoppingBasket, label: "Shopping list" },
  { view: "edward", icon: Sprout, label: "For Edward" },
  { view: "changes", icon: MessagesSquare, label: "Changes" },
];

export function MenuPage({ plan, role, week, query }: Props) {
  const view = sections.find(section => section.view === query.view)?.view ?? "meals";
  const current = week === mondayOnOrBefore(londonToday());
  const canCreate = can(role, "createPlan");
  const canSuggest = can(role, "suggestPlan") && plan?.status !== "approved";
  const weekUrl = `/week/${week}`;
  const changes = canSuggest || Boolean(plan?.suggestions.length);
  const days = plan && menuDays(plan);
  return (
    <>
      <header className="week-heading">
        <div>
          <h1>{current ? "This week’s" : "Weekly"} <em>menu</em></h1>
          {plan && (
            <div className="week-status" role="status">
              <PlanStatusText status={plan.status} approver={plan.approvedByName} />
              <span><UsersRound aria-hidden="true" size={18} />{plan.edwardWeek ? "Edward is here" : "Edward is away"}</span>
            </div>
          )}
        </div>
        <WeekNavigation week={week} view={view} hasPlan={!!plan} />
      </header>

      {!plan || !days ? (
        <section className="section" id={current ? "today" : undefined}>
          <EmptyState icon={<CalendarPlus aria-hidden="true" />} title="No menu for this week yet">
            {canCreate ? <NewWeekForm week={week} /> : <p>Check back when a week has been planned.</p>}
            <Link className="text-link" href="/">Go to the main menu</Link>
          </EmptyState>
        </section>
      ) : (
        <>
          <div className="week-tools">
            <nav className="menu-tabs" aria-label="On this plan">
              {sections.filter(section => section.view !== "changes" || changes).map(({ view: key, label, icon: Icon }) => (
                <Link href={key === "meals" ? weekUrl : `${weekUrl}?view=${key}`} key={key}
                  aria-current={view === key ? "page" : undefined} scroll={false}>
                  <Icon aria-hidden="true" />{label}
                  {key === "changes" && plan.pendingSuggestions > 0 && ` (${plan.pendingSuggestions})`}
                </Link>
              ))}
            </nav>
            {(canCreate || plan.heroMediaId || plan.heroCredit) && (
              <Dialog title="Week details" className="icon-button week-options" label="Week details"
                trigger={<><Ellipsis aria-hidden="true" /><span>Week details</span></>}>
                <div className="stack">
                  {plan.heroMediaId && (
                    <figure>
                      <img className="week-cover" src={`/api/media/${plan.heroMediaId}`} alt="" loading="lazy" />
                      {plan.heroCredit && <figcaption className="credit">{plan.heroCredit}</figcaption>}
                    </figure>
                  )}
                  <h3>{weekRange(week)}</h3>
                  <PlanStatusText status={plan.status} approver={plan.approvedByName} />
                  {can(role, "reopenPlan") && plan.status === "approved" && <PlanAction id={plan.id} reopen />}
                  {canCreate && <NewWeekForm week={addDays(week, 7)} />}
                </div>
              </Dialog>
            )}
          </div>
          {plan.status !== "approved" && canCreate && (
            <div className="approval-line">
              {plan.pendingSuggestions > 0 ? (
                <Link href={`${weekUrl}?view=changes`}>Review pending changes before approval</Link>
              ) : can(role, "approvePlan") ? <PlanAction id={plan.id} /> : <p>Waiting for James to approve this week.</p>}
              {canSuggest && view !== "changes" && <Link className="text-link" href={`${weekUrl}?view=changes`}>
                <MessagesSquare aria-hidden="true" />Suggest a change
              </Link>}
            </div>
          )}
          {view === "shopping" ? (
            <Shopping key={plan.id} planId={plan.id} lines={plan.grocery} canTick={can(role, "tickGrocery")} note={plan.shopNote} />
          ) : view === "edward" ? (
            <FamilyNotes plan={plan} canDecide={can(role, "decideTweak")} />
          ) : view === "changes" && changes ? (
            <section className="menu-section narrow">
              <h2>Suggested changes</h2>
              {canSuggest && <SuggestionForm planId={plan.id} key={plan.id} slots={days.flatMap(day => day.slots.map(slot => ({
                id: slot.id, label: `${formatDay(day.date)} · ${slot.meal}`,
              })))} />}
              <Suggestions items={plan.suggestions.map(item => ({
                id: item.id, body: item.body, author: item.author, status: item.status,
                meal: days.flatMap(day => day.slots).find(slot => slot.id === item.slotId)?.title,
              }))} canDecide={can(role, "resolveSuggestion")} />
            </section>
          ) : (
            <section className="week-grid" aria-label="Meals by day">
              {days.map(day => <DailyMenu key={day.date} day={day} />)}
            </section>
          )}
        </>
      )}
    </>
  );
}

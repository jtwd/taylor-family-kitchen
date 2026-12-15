import { Link } from "@/components/link";
import {
  CalendarDays, CalendarPlus, ChevronLeft, ChevronRight, CircleCheck, Clock,
  Ellipsis, MessagesSquare, ShoppingBasket, Sprout, UsersRound, Utensils,
} from "lucide-react";
import { can } from "@/lib/access";
import { dayNutrition, type NutritionGoal } from "@/lib/goals";
import { slotsForHousehold, slotsForPerson } from "@/lib/meals";
import { menuDays, weekRange, type MenuDay, type Plan, type Slot } from "@/lib/menu";
import { listFamily, listNutritionGoals, menuRecipeIndex } from "@/lib/service";
import { PLAN_LABEL, type PlanStatus, type Role } from "@/lib/types";
import { addDays, formatDay, londonToday, mondayOnOrBefore } from "@/lib/weeks";
import { Dialog } from "./dialog";
import { EmptyState } from "./ui";
import { DailyMenu } from "./menu/day";
import { NewWeekForm, PlanAction, SuggestionForm, Suggestions } from "./menu/changes";
import { Shopping } from "./menu/shopping";
import { FamilyNotes } from "./menu/family-notes";
import { DayNutrition, type NutritionCard } from "./nutrition-chart";

export type MenuQuery = { view?: string; who?: string };
type Viewer = { id: string; name: string; role: Role };
type Props = { plan: Plan | null; viewer: Viewer; week: string; query: MenuQuery };
type Member = { id: string; name: string; role: string };
type StoredGoal = NutritionGoal & { userId: string };

function querySuffix(view: string, who: string | null) {
  const params = new URLSearchParams();
  if (view !== "meals") params.set("view", view);
  if (who) params.set("who", who);
  const query = params.toString();
  return query ? `?${query}` : "";
}

function WeekNavigation({ week, view, who, hasPlan }: { week: string; view: string; who: string | null; hasPlan: boolean }) {
  const current = mondayOnOrBefore(londonToday());
  const anchor = current === week && view === "meals" && hasPlan;
  const suffix = querySuffix(view, who);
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
      <Link className="text-link today-link" href={anchor ? "#today" : `/week/${current}${suffix}#today`}>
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

async function menuWithRecipes(plan: Plan, role: Role) {
  const days = menuDays(plan);
  const slots = days.flatMap(day => day.slots);
  const needed = slots.some(slot => slot.recipeId && (
    role === "child" || !slot.title || (slot.meal === "dinner" && !slot.mediaId)
  ));
  if (!needed) return days;

  const ids = slots.flatMap(slot => slot.recipeId ? [slot.recipeId] : []);
  const recipes = await menuRecipeIndex(ids, role);
  return days.map(day => ({
    ...day,
    slots: day.slots.map(slot => {
      if (!slot.recipeId) return slot;
      const recipe = recipes.get(slot.recipeId);
      // A child's menu must not point to an inaccessible proposal.
      if (!recipe) return { ...slot, recipeId: null, recipeNutrition: null };
      const usePhoto = slot.meal === "dinner" && !slot.mediaId;
      return {
        ...slot,
        title: slot.title || recipe.title,
        mediaId: usePhoto ? recipe.mediaId : slot.mediaId,
        photoCredit: usePhoto ? recipe.credit ?? slot.photoCredit : slot.photoCredit,
      };
    }),
  }));
}

function heading(week: string, monday: string) {
  if (week === monday) return "This week’s";
  if (week === addDays(monday, 7)) return "Next week’s";
  if (week === addDays(monday, -7)) return "Last week’s";
  return week > monday ? "Upcoming" : "Past";
}

function focusOf(viewer: Viewer, family: Member[], who: string | undefined) {
  if (viewer.role === "owner" && who === "everyone") return "everyone";
  if (viewer.role === "owner" && who && family.some((person) => person.id === who)) return who;
  return viewer.id;
}

function personChart(slots: Slot[], person: Member, goal: StoredGoal | null): NutritionCard {
  return {
    name: person.name,
    source: goal?.sourceNote ?? "",
    rows: dayNutrition(slotsForPerson(slots, person.id), goal),
  };
}

export async function MenuPage({ plan, viewer, week, query }: Props) {
  const role = viewer.role;
  const monday = mondayOnOrBefore(londonToday());
  const canCreate = can(role, "createPlan");
  const canSuggest = can(role, "suggestPlan") && plan?.status !== "approved";
  const weekUrl = `/week/${week}`;
  const changes = canSuggest || Boolean(plan?.suggestions.length);
  const available = sections.filter(section => section.view !== "changes" || changes);
  const view = available.find(section => section.view === query.view)?.view ?? "meals";
  const family = plan ? await listFamily() : [];
  const goals = plan ? await listNutritionGoals() : [];
  const focusId = focusOf(viewer, family, query.who);
  const whoParam = role === "owner" && focusId !== viewer.id ? focusId : null;
  const members = family.length ? family : [{ id: viewer.id, name: viewer.name, role }];
  const chartPeople = focusId === "everyone" ? members : members.filter((person) => person.id === focusId);
  const goalFor = (id: string) => goals.find((goal) => goal.userId === id) ?? null;
  const allDays = plan && (view === "meals" || view === "changes") ? await menuWithRecipes(plan, role) : [];
  const days = allDays.map((day) => ({
    ...day,
    slots: focusId === "everyone" ? slotsForHousehold(day.slots) : slotsForPerson(day.slots, focusId),
  }));
  const panelDay = days.find((day) => day.date === londonToday()) ?? days[0];
  const chartsFor = (day: MenuDay) => chartPeople.map((person) => personChart(day.slots, person, goalFor(person.id)));
  return (
    <>
      <header className="week-heading">
        <div>
          <h1>{heading(week, monday)} <em>menu</em></h1>
          {plan && (
            <div className="week-status" role="status">
              <PlanStatusText status={plan.status} approver={plan.approvedByName} />
              <span><UsersRound aria-hidden="true" size={18} />{plan.edwardWeek ? "Edward is here" : "Edward is away"}</span>
            </div>
          )}
        </div>
        <WeekNavigation week={week} view={view} who={whoParam} hasPlan={!!plan} />
        {plan && role === "owner" && (
          <nav className="who-switch" aria-label="Whose plan">
            {members.map((person) => (
              <Link key={person.id} href={`${weekUrl}${querySuffix(view, person.id === viewer.id ? null : person.id)}`}
                aria-current={focusId === person.id ? "true" : undefined} scroll={false}>
                {person.name}{person.id === viewer.id ? " (you)" : ""}
              </Link>
            ))}
            <Link href={`${weekUrl}${querySuffix(view, "everyone")}`} aria-current={focusId === "everyone" ? "true" : undefined} scroll={false}>
              Everyone
            </Link>
          </nav>
        )}
        {plan && role !== "owner" && <p className="who-note">{viewer.name}’s meals</p>}
      </header>

      {!plan || !days ? (
        <section className="section" id={week === monday ? "today" : undefined}>
          <EmptyState icon={<CalendarPlus aria-hidden="true" />} title="No menu for this week yet">
            {canCreate ? <NewWeekForm key={week} week={week} /> : <p>Check back when a week has been planned.</p>}
            <Link className="text-link" href="/">Go to the main menu</Link>
          </EmptyState>
        </section>
      ) : (
        <>
          <div className="week-tools">
            <nav className="menu-tabs" aria-label="On this plan">
              {available.map(({ view: key, label, icon: Icon }) => (
                <Link href={`${weekUrl}${querySuffix(key, whoParam)}`} key={key}
                  aria-current={view === key ? "page" : undefined} scroll={false}>
                  <Icon aria-hidden="true" />{label}
                  {key === "changes" && plan.pendingSuggestions > 0 && ` (${plan.pendingSuggestions})`}
                </Link>
              ))}
            </nav>
            {(canCreate || plan.heroMediaId || plan.heroCredit) && (
              <Dialog key={week} title="Week details" className="icon-button week-options" label="Week details"
                trigger={<><Ellipsis aria-hidden="true" /><span>Week details</span></>}>
                <div className="stack">
                  {plan.heroMediaId && (
                    <figure>
                      <img className="week-cover" src={`/api/media/${plan.heroMediaId}`} alt="" loading="lazy" />
                      {plan.heroCredit && <figcaption className="credit">{plan.heroCredit}</figcaption>}
                    </figure>
                  )}
                  {!plan.heroMediaId && plan.heroCredit && <p className="credit">{plan.heroCredit}</p>}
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
                <Link href={`${weekUrl}${querySuffix("changes", whoParam)}`}>Review pending changes before approval</Link>
              ) : can(role, "approvePlan") ? <PlanAction id={plan.id} /> : <p>Waiting for James to approve this week.</p>}
              {canSuggest && view !== "changes" && <Link className="text-link" href={`${weekUrl}${querySuffix("changes", whoParam)}`}>
                <MessagesSquare aria-hidden="true" />Suggest a change
              </Link>}
            </div>
          )}
          {view === "meals" && panelDay && (
            <DayNutrition date={panelDay.date} charts={chartsFor(panelDay)} edit={role === "owner"} />
          )}
          {view === "shopping" ? (
            <Shopping key={plan.id} planId={plan.id} lines={plan.grocery} canTick={can(role, "tickGrocery")} note={plan.shopNote} />
          ) : view === "edward" ? (
            <FamilyNotes plan={plan} canDecide={can(role, "decideTweak")} />
          ) : view === "changes" && changes ? (
            <section className="menu-section narrow">
              <h2>Suggested changes</h2>
              {canSuggest && <SuggestionForm planId={plan.id} key={plan.id} slots={allDays.flatMap(day => day.slots.map(slot => ({
                id: slot.id,
                label: `${formatDay(day.date)} · ${slot.meal}${slot.audience === "selected" && slot.people.length ? ` · ${slot.people.map(person => person.name).join(", ")}` : ""}`,
              })))} />}
              <Suggestions items={plan.suggestions.map(item => ({
                id: item.id, body: item.body, author: item.author, status: item.status,
                meal: allDays.flatMap(day => day.slots).find(slot => slot.id === item.slotId)?.title,
              }))} canDecide={can(role, "resolveSuggestion")} />
            </section>
          ) : (
            <section id="meals" className="week-grid" aria-label="Meals by day">
              {days.map(day => <DailyMenu key={day.date} day={day} />)}
            </section>
          )}
        </>
      )}
    </>
  );
}

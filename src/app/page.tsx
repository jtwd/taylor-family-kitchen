import { MenuPage, type MenuQuery } from "@/components/plan-board";
import { findHomePlan, pageActor } from "@/lib/service";
import { londonToday, mondayOnOrBefore } from "@/lib/weeks";

export default async function HomePage({ searchParams }: { searchParams: Promise<MenuQuery> }) {
  const actor = await pageActor();
  const plan = await findHomePlan();
  return <MenuPage plan={plan} role={actor.role} query={await searchParams}
    week={plan?.weekStart ?? mondayOnOrBefore(londonToday())} />;
}

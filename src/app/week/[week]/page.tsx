import { notFound } from "next/navigation";
import { MenuPage, type MenuQuery } from "@/components/plan-board";
import { weekRange } from "@/lib/menu";
import { getPlanByWeek, pageActor } from "@/lib/service";
import { isMonday } from "@/lib/weeks";

type Props = { params: Promise<{ week: string }>; searchParams: Promise<MenuQuery> };

function validWeek(week: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(week) && isMonday(week)
    && new Date(week).toISOString().slice(0, 10) === week;
}

export async function generateMetadata({ params }: Props) {
  const { week } = await params;
  return { title: validWeek(week) ? weekRange(week) : "Week not found" };
}

export default async function WeekPage({ params, searchParams }: Props) {
  const actor = await pageActor();
  const { week } = await params;
  if (!validWeek(week)) notFound();
  const plan = await getPlanByWeek(week);
  return <MenuPage plan={plan} role={actor.role} week={week} query={await searchParams} />;
}

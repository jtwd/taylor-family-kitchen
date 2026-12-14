import type { findHomePlan } from "./service";
import { addDays, formatWeek } from "./weeks";

export type Plan = NonNullable<Awaited<ReturnType<typeof findHomePlan>>>;
export type Slot = Plan["days"][number]["slots"][number];

export function menuDays(plan: Pick<Plan, "weekStart" | "days" | "looseSlots">) {
  // Chef may send a meal without a corresponding day of training or prep notes.
  return Array.from({ length: 7 }, (_, dayIndex) => {
    const notes = plan.days.find(day => day.dayIndex === dayIndex);
    const slots = notes?.slots ?? plan.looseSlots.filter(slot => slot.dayIndex === dayIndex);
    return { date: addDays(plan.weekStart, dayIndex), notes, slots };
  });
}

export type MenuDay = ReturnType<typeof menuDays>[number];

export function weekRange(start: string) {
  const end = addDays(start, 6);
  if (start.slice(0, 4) !== end.slice(0, 4)) return `${formatWeek(start)} – ${formatWeek(end)}`;
  const first = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: start.slice(5, 7) === end.slice(5, 7) ? undefined : "long",
    timeZone: "UTC",
  }).format(new Date(start));
  return `${first}–${formatWeek(end)}`;
}

export function weekday(date: string, length: "short" | "long" = "long") {
  return new Intl.DateTimeFormat("en-GB", { weekday: length, timeZone: "UTC" }).format(new Date(date));
}

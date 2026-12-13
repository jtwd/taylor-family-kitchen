/** Anchor Monday. Edward is with James and Carla this week and every other week. */
export const EDWARD_WEEK_ANCHOR = "2026-12-14";

export function londonToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Monday of the London week that contains this calendar date. */
export function mondayOnOrBefore(iso: string): string {
  const date = new Date(`${iso}T12:00:00Z`);
  const day = date.getUTCDay();
  const diff = day === 0 ? 6 : day - 1;
  return addDays(iso, -diff);
}

export function isMonday(iso: string): boolean {
  return new Date(`${iso}T12:00:00Z`).getUTCDay() === 1;
}

export function isEdwardWeek(weekStart: string): boolean {
  const anchor = new Date(`${EDWARD_WEEK_ANCHOR}T12:00:00Z`).getTime();
  const week = new Date(`${weekStart}T12:00:00Z`).getTime();
  const weeks = Math.round((week - anchor) / (7 * 24 * 60 * 60 * 1000));
  return weeks % 2 === 0;
}

export function formatDay(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  }).format(new Date(`${iso}T12:00:00Z`));
}

export function formatWeek(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso}T12:00:00Z`));
}

export function weekRelation(weekStart: string, today = londonToday()): "This week" | "Coming up" | "Recent" {
  const current = mondayOnOrBefore(today);
  if (weekStart === current) return "This week";
  if (weekStart > current) return "Coming up";
  return "Recent";
}

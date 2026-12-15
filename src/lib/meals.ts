import { HttpError } from "@/lib/access";
import { MEALS, type Meal } from "@/lib/types";

export type Plate = {
  meal: string;
  audience?: string | null;
  people?: { id: string; name: string }[];
};

/** A person's own plate overrides the shared one. A plate for other people is skipped. */
export function slotsForPerson<T extends Plate>(slots: T[], personId: string): T[] {
  return MEALS.flatMap((meal) => {
    const rows = slots.filter((slot) => slot.meal === meal);
    const own = rows.find(
      (slot) => slot.audience === "selected" && slot.people?.some((person) => person.id === personId),
    );
    if (own) return [own];
    const shared = rows.find((slot) => (slot.audience ?? "everyone") === "everyone");
    return shared ? [shared] : [];
  });
}

/** Shared plate first, then anyone's own plate, in breakfast, lunch, dinner order. */
export function slotsForHousehold<T extends Plate>(slots: T[]): T[] {
  return [...slots].sort((a, b) => {
    const meal = MEALS.indexOf(a.meal as Meal) - MEALS.indexOf(b.meal as Meal);
    if (meal) return meal;
    const rank = (slot: Plate) => ((slot.audience ?? "everyone") === "everyone" ? 0 : 1);
    return rank(a) - rank(b);
  });
}

type FamilyPerson = { id: string; name: string; email: string };

/** `null` or an empty list is the shared plate. Names, first names, emails and user ids are accepted. */
export function matchPeople(family: FamilyPerson[], labels: string[] | null | undefined): {
  audience: "everyone" | "selected";
  userIds: string[];
} {
  if (!labels?.length) return { audience: "everyone", userIds: [] };
  const userIds: string[] = [];
  for (const label of labels) {
    const text = label.trim();
    const key = text.toLowerCase();
    if (!key || key === "everyone" || key === "all" || key === "household") {
      throw new HttpError(400, "Leave a shared meal unassigned. Name someone only for their own plate.");
    }
    const matches = family.filter((person) => {
      const name = person.name.trim().toLowerCase();
      return person.id === text || person.email.toLowerCase() === key || name === key || name.split(/\s+/)[0] === key;
    });
    if (matches.length !== 1) {
      throw new HttpError(
        400,
        matches.length
          ? `${text} matches more than one person. Use an email address.`
          : `No one in the family is called ${text}.`,
      );
    }
    if (!userIds.includes(matches[0].id)) userIds.push(matches[0].id);
  }
  return { audience: "selected", userIds };
}

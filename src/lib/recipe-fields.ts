import type { Nutrition, SourceKind } from "./types";

export const sourceLabels: Record<SourceKind, string> = {
  url: "Website",
  tv: "TV show",
  cookbook: "Cookbook",
  own: "Our own",
};

export const nutrientFields = [
  ["kcal", "Energy", "kcal"],
  ["protein_g", "Protein", "g"],
  ["carbs_g", "Carbohydrate", "g"],
  ["sugars_g", "Sugars", "g"],
  ["fat_g", "Fat", "g"],
  ["saturates_g", "Saturates", "g"],
  ["fibre_g", "Fibre", "g"],
  ["salt_g", "Salt", "g"],
  ["calcium_mg", "Calcium", "mg"],
  ["iron_mg", "Iron", "mg"],
  ["vitamin_d_ug", "Vitamin D", "µg"],
] as const satisfies ReadonlyArray<[Exclude<keyof Nutrition, "note">, string, string]>;

export function webAddress(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

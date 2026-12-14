import type { Nutrition } from "@/lib/types";
import { MEAL_LABEL, type Meal } from "@/lib/types";

/**
 * Daily nutrition goals.
 *
 * James — his training plan, as used on the week of 14 December 2026:
 * 2,300 kcal, 160 g protein, 70 g fat, 255 g carbohydrate, and at least 30 g fibre.
 * Sugar and salt are not part of that plan.
 *
 * Carla — UK food labelling Reference Intakes for an average adult woman.
 * NHS “Reference intakes explained” (the labelling RI; retained Regulation (EU)
 * No 1169/2011 Annex XIII) gives energy 8,400 kJ / 2,000 kcal, protein 50 g,
 * carbohydrate at least 260 g, total fat less than 70 g, total sugars 90 g and
 * salt less than 6 g. The labelling RI has no fibre figure. Fibre is 30 g, the
 * recommendation for adults in SACN Carbohydrates and Health (2015).
 *
 * Edward — Public Health England, Government Dietary Recommendations (August 2016),
 * Table 1, males aged 11–14 years. PHE gateway 2016202.
 * Energy 10.5 MJ / 2,500 kcal is the SACN Dietary Reference Values for Energy (2011)
 * figure, capped for 11–18 year old males. Protein 42.1 g is the RNI from COMA
 * Dietary Reference Values (1991). Fat less than 97 g is 35% of food energy (COMA).
 * Carbohydrate at least 333 g is 50% of dietary energy, and free sugars less than
 * 33 g are 5% of food energy, both from SACN Carbohydrates and Health (2015).
 * Salt less than 6.0 g is from SACN Salt and Health (2003). Fibre 25 g is from
 * SACN Carbohydrates and Health (2015).
 *
 * A target is “about” this amount (on track within 10% either side). A minimum
 * flags a shortfall only. A maximum flags an excess only.
 */

export type Bound = "target" | "min" | "max";

export type NutritionGoal = {
  kcal: number | null;
  kcalBound: Bound;
  proteinG: number | null;
  proteinBound: Bound;
  carbsG: number | null;
  carbsBound: Bound;
  fatG: number | null;
  fatBound: Bound;
  fibreG: number | null;
  fibreBound: Bound;
  sugarsG: number | null;
  sugarsBound: Bound;
  sugarsLabel: string;
  saltG: number | null;
  saltBound: Bound;
  sourceNote: string;
};

const TARGET: Bound = "target";
const MIN: Bound = "min";
const MAX: Bound = "max";

export const RECOMMENDED: Record<"james" | "carla" | "edward", NutritionGoal> = {
  james: {
    kcal: 2300,
    kcalBound: TARGET,
    proteinG: 160,
    proteinBound: TARGET,
    carbsG: 255,
    carbsBound: TARGET,
    fatG: 70,
    fatBound: TARGET,
    fibreG: 30,
    fibreBound: MIN,
    sugarsG: null,
    sugarsBound: MAX,
    sugarsLabel: "Sugars",
    saltG: null,
    saltBound: MAX,
    sourceNote: "James’s training plan.",
  },
  carla: {
    kcal: 2000,
    kcalBound: TARGET,
    proteinG: 50,
    proteinBound: MIN,
    carbsG: 260,
    carbsBound: MIN,
    fatG: 70,
    fatBound: MAX,
    fibreG: 30,
    fibreBound: MIN,
    sugarsG: 90,
    sugarsBound: MAX,
    sugarsLabel: "Sugars",
    saltG: 6,
    saltBound: MAX,
    sourceNote: "UK Reference Intakes for an average adult woman. Fibre is the adult SACN recommendation.",
  },
  edward: {
    kcal: 2500,
    kcalBound: TARGET,
    proteinG: 42.1,
    proteinBound: MIN,
    carbsG: 333,
    carbsBound: MIN,
    fatG: 97,
    fatBound: MAX,
    fibreG: 25,
    fibreBound: MIN,
    sugarsG: 33,
    sugarsBound: MAX,
    sugarsLabel: "Free sugars",
    saltG: 6,
    saltBound: MAX,
    sourceNote: "UK government dietary recommendations for a boy aged 11–14 (PHE 2016).",
  },
};

export function blankGoal(): NutritionGoal {
  return {
    kcal: null,
    kcalBound: "target",
    proteinG: null,
    proteinBound: "min",
    carbsG: null,
    carbsBound: "min",
    fatG: null,
    fatBound: "max",
    fibreG: null,
    fibreBound: "min",
    sugarsG: null,
    sugarsBound: "max",
    sugarsLabel: "Sugars",
    saltG: null,
    saltBound: "max",
    sourceNote: "Set by the owner.",
  };
}

export function recommendedFor(name: string): NutritionGoal | null {
  const key = name.trim().toLowerCase().split(/\s+/)[0];
  if (key === "james" || key === "carla" || key === "edward") return RECOMMENDED[key];
  return null;
}

export function sameGoal(left: NutritionGoal, right: NutritionGoal): boolean {
  const keys = ["kcal", "proteinG", "carbsG", "fatG", "fibreG", "sugarsG", "saltG"] as const;
  return keys.every((key) => left[key] === right[key]);
}

export function asBound(value: string): Bound {
  return value === "min" || value === "max" || value === "target" ? value : "target";
}

const TARGET_BAND = 0.1;

export type NutrientStatus = "missing" | "partial" | "short" | "over" | "ok" | "open";

export type NutrientRow = {
  key: string;
  label: string;
  actual: number | null;
  goal: number | null;
  bound: Bound | null;
  status: NutrientStatus;
  detail: string;
  places: number;
  unit: string;
};

export type Portion = {
  meal: string;
  title: string | null;
  kcal: number | null;
  proteinG: number | null;
  recipeNutrition: Nutrition | null;
};

const NUTRIENTS: {
  key: keyof Nutrition;
  goal: keyof NutritionGoal;
  bound: keyof NutritionGoal;
  label: (goal: NutritionGoal | null) => string;
  unit: string;
  places: number;
}[] = [
  { key: "kcal", goal: "kcal", bound: "kcalBound", label: () => "Energy", unit: "kcal", places: 0 },
  { key: "protein_g", goal: "proteinG", bound: "proteinBound", label: () => "Protein", unit: "g", places: 1 },
  { key: "carbs_g", goal: "carbsG", bound: "carbsBound", label: () => "Carbohydrate", unit: "g", places: 1 },
  { key: "fat_g", goal: "fatG", bound: "fatBound", label: () => "Fat", unit: "g", places: 1 },
  { key: "fibre_g", goal: "fibreG", bound: "fibreBound", label: () => "Fibre", unit: "g", places: 1 },
  { key: "sugars_g", goal: "sugarsG", bound: "sugarsBound", label: (goal) => goal?.sugarsLabel || "Sugars", unit: "g", places: 1 },
  { key: "salt_g", goal: "saltG", bound: "saltBound", label: () => "Salt", unit: "g", places: 2 },
];

export function formatAmount(value: number, unit: string, places: number): string {
  const digits = unit === "kcal" ? 0 : places;
  const text = value.toLocaleString("en-GB", { maximumFractionDigits: digits, minimumFractionDigits: 0 });
  return `${text} ${unit}`;
}

function goalPhrase(value: number, bound: Bound, unit: string, places: number): string {
  const word = bound === "min" ? "at least" : bound === "max" ? "up to" : "about";
  return `${word} ${formatAmount(value, unit, places)}`;
}

export function compareWithGoal(actual: number, goal: number, bound: Bound): "short" | "over" | "ok" {
  if (bound === "min") return actual + 1e-9 >= goal ? "ok" : "short";
  if (bound === "max") return actual <= goal + 1e-9 ? "ok" : "over";
  const low = goal * (1 - TARGET_BAND);
  const high = goal * (1 + TARGET_BAND);
  if (actual < low) return "short";
  if (actual > high) return "over";
  return "ok";
}

function mealName(meal: string): string {
  return meal in MEAL_LABEL ? MEAL_LABEL[meal as Meal].toLowerCase() : meal;
}

function listed(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

function portionValue(portion: Portion, key: keyof Nutrition): number | null {
  const fromRecipe = portion.recipeNutrition?.[key];
  if (typeof fromRecipe === "number" && Number.isFinite(fromRecipe)) return fromRecipe;
  if (key === "kcal" && portion.kcal != null && Number.isFinite(portion.kcal)) return portion.kcal;
  if (key === "protein_g" && portion.proteinG != null && Number.isFinite(portion.proteinG)) return portion.proteinG;
  return null;
}

/** Sum one day of plates. A recipe’s per-serving figure wins; a meal without a recipe can still contribute kcal and protein. */
export function dayNutrition(portions: Portion[], goal: NutritionGoal | null): NutrientRow[] {
  const rows: NutrientRow[] = [];
  for (const nutrient of NUTRIENTS) {
    const label = nutrient.label(goal);
    const target = goal ? goal[nutrient.goal] : null;
    const bound = goal ? (goal[nutrient.bound] as Bound) : null;
    const goalValue = typeof target === "number" ? target : null;
    const known: number[] = [];
    const missing: string[] = [];
    for (const portion of portions) {
      const value = portionValue(portion, nutrient.key);
      if (value == null) missing.push(mealName(portion.meal));
      else known.push(value);
    }
    const actual = known.length ? known.reduce((sum, value) => sum + value, 0) : null;
    if (goalValue == null && actual == null) continue;

    let status: NutrientStatus;
    let detail: string;
    const phrase = goalValue != null && bound ? goalPhrase(goalValue, bound, nutrient.unit, nutrient.places) : "";
    if (actual == null) {
      status = "missing";
      detail = phrase ? `No data for ${label.toLowerCase()} · ${phrase}` : `No data for ${label.toLowerCase()}`;
    } else if (missing.length) {
      status = "partial";
      detail = `No data for ${listed(missing)}${phrase ? ` · ${phrase}` : ""}`;
    } else if (goalValue == null || !bound) {
      status = "open";
      detail = "No goal set";
    } else {
      status = compareWithGoal(actual, goalValue, bound);
      const gap = Math.abs(actual - goalValue);
      if (status === "short") detail = `Short by ${formatAmount(gap, nutrient.unit, nutrient.places)} · ${phrase}`;
      else if (status === "over") detail = `${formatAmount(gap, nutrient.unit, nutrient.places)} over · ${phrase}`;
      else if (bound === "min") detail = `Met · ${phrase}`;
      else if (bound === "max") detail = `Within limit · ${phrase}`;
      else detail = `On track · ${phrase}`;
    }
    if (nutrient.key === "sugars_g" && goal?.sugarsLabel === "Free sugars" && actual != null) {
      detail = `${detail}. Recipe sugars may include fruit and milk.`;
    }
    rows.push({
      key: nutrient.key,
      label,
      actual,
      goal: goalValue,
      bound,
      status,
      detail,
      places: nutrient.places,
      unit: nutrient.unit,
    });
  }
  return rows;
}

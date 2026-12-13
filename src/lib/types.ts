export const ROLES = ["owner", "adult", "child"] as const;
export type Role = (typeof ROLES)[number];

export const LIBRARY_STATUSES = [
  "would_like",
  "trying",
  "favourite",
  "dropped",
  "proposed",
] as const;
export type RecipeStatus = (typeof LIBRARY_STATUSES)[number];

export const PLAN_STATUSES = [
  "draft",
  "proposed",
  "changes_suggested",
  "approved",
] as const;
export type PlanStatus = (typeof PLAN_STATUSES)[number];

export const MEALS = ["breakfast", "lunch", "dinner"] as const;
export type Meal = (typeof MEALS)[number];

export const SOURCE_KINDS = ["url", "tv", "cookbook", "own"] as const;
export type SourceKind = (typeof SOURCE_KINDS)[number];

export type Ingredient = {
  quantity: string;
  unit: string;
  item: string;
};

export type Nutrition = {
  kcal: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  sugars_g: number | null;
  fat_g: number | null;
  saturates_g: number | null;
  fibre_g: number | null;
  salt_g: number | null;
  calcium_mg: number | null;
  iron_mg: number | null;
  vitamin_d_ug: number | null;
  note?: string;
};

export function blankNutrition(): Nutrition {
  return {
    kcal: null,
    protein_g: null,
    carbs_g: null,
    sugars_g: null,
    fat_g: null,
    saturates_g: null,
    fibre_g: null,
    salt_g: null,
    calcium_mg: null,
    iron_mg: null,
    vitamin_d_ug: null,
  };
}

export function isRole(value: unknown): value is Role {
  return value === "owner" || value === "adult" || value === "child";
}

export const STATUS_LABEL: Record<RecipeStatus, string> = {
  would_like: "Would like to try",
  trying: "Trying this week",
  favourite: "Our favourites",
  dropped: "Dropped",
  proposed: "Proposed by Chef",
};

export const PLAN_LABEL: Record<PlanStatus, string> = {
  draft: "Draft",
  proposed: "Proposed",
  changes_suggested: "Changes suggested",
  approved: "Approved",
};

export const MEAL_LABEL: Record<Meal, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
};

export const SCORE_LABEL: Record<number, string> = {
  0: "Doesn't like",
  1: "It's ok",
  2: "It's nice",
  3: "I love it",
};

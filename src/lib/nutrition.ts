import { toGrams } from "@/lib/ingredients";
import { blankNutrition, type Ingredient, type Nutrition } from "@/lib/types";

/**
 * Rough per-100g figures for estimating a recipe when the page has no
 * nutrition data. They are rounded typical values, not a copy of McCance &
 * Widdowson and not a lab analysis. Salt is grams of salt, not sodium.
 * Vitamin D is micrograms. Unmatched ingredient lines are skipped.
 */
type Per100 = {
  keys: string[];
  kcal: number;
  protein: number;
  carbs: number;
  sugars: number;
  fat: number;
  saturates: number;
  fibre: number;
  salt: number;
  calcium: number;
  iron: number;
  vitaminD: number;
};

const FOODS: Per100[] = [
  { keys: ["chicken breast"], kcal: 106, protein: 24, carbs: 0, sugars: 0, fat: 1.1, saturates: 0.3, fibre: 0, salt: 0.15, calcium: 7, iron: 0.5, vitaminD: 0.1 },
  { keys: ["chicken thigh"], kcal: 150, protein: 19, carbs: 0, sugars: 0, fat: 8, saturates: 2.2, fibre: 0, salt: 0.2, calcium: 8, iron: 0.7, vitaminD: 0.1 },
  { keys: ["whole chicken", "chicken"], kcal: 180, protein: 22, carbs: 0, sugars: 0, fat: 10, saturates: 2.8, fibre: 0, salt: 0.2, calcium: 10, iron: 0.7, vitaminD: 0.2 },
  { keys: ["pork shoulder"], kcal: 230, protein: 18, carbs: 0, sugars: 0, fat: 18, saturates: 6.5, fibre: 0, salt: 0.15, calcium: 10, iron: 0.9, vitaminD: 0.5 },
  { keys: ["sausage"], kcal: 280, protein: 13, carbs: 4, sugars: 1, fat: 23, saturates: 8, fibre: 0.5, salt: 1.6, calcium: 20, iron: 1, vitaminD: 0.6 },
  { keys: ["bacon", "pancetta"], kcal: 250, protein: 18, carbs: 0, sugars: 0, fat: 20, saturates: 7, fibre: 0, salt: 3.2, calcium: 10, iron: 0.6, vitaminD: 0.4 },
  { keys: ["chorizo"], kcal: 350, protein: 20, carbs: 2, sugars: 1, fat: 29, saturates: 11, fibre: 0, salt: 2.8, calcium: 20, iron: 1.5, vitaminD: 0.5 },
  { keys: ["corned beef"], kcal: 220, protein: 24, carbs: 1, sugars: 0, fat: 13, saturates: 6, fibre: 0, salt: 2.0, calcium: 15, iron: 2.4, vitaminD: 0.2 },
  { keys: ["white fish", "haddock", "pollock", "hake", "hoki", "cod"], kcal: 80, protein: 18, carbs: 0, sugars: 0, fat: 0.7, saturates: 0.2, fibre: 0, salt: 0.2, calcium: 20, iron: 0.3, vitaminD: 0.8 },
  { keys: ["pepperoni"], kcal: 470, protein: 20, carbs: 2, sugars: 1, fat: 42, saturates: 16, fibre: 0, salt: 4.0, calcium: 20, iron: 1.2, vitaminD: 0.4 },
  { keys: ["egg"], kcal: 143, protein: 13, carbs: 0.5, sugars: 0.5, fat: 10, saturates: 2.8, fibre: 0, salt: 0.4, calcium: 50, iron: 1.9, vitaminD: 1.8 },
  { keys: ["cheddar", "cheese"], kcal: 416, protein: 25, carbs: 0.1, sugars: 0.1, fat: 35, saturates: 22, fibre: 0, salt: 1.8, calcium: 740, iron: 0.3, vitaminD: 0.3 },
  { keys: ["mozzarella"], kcal: 250, protein: 18, carbs: 2, sugars: 1, fat: 19, saturates: 12, fibre: 0, salt: 0.8, calcium: 400, iron: 0.2, vitaminD: 0.2 },
  { keys: ["parmesan"], kcal: 420, protein: 36, carbs: 0, sugars: 0, fat: 30, saturates: 19, fibre: 0, salt: 1.6, calcium: 1100, iron: 0.2, vitaminD: 0.3 },
  { keys: ["yogurt", "yoghurt"], kcal: 55, protein: 5, carbs: 7, sugars: 7, fat: 0.2, saturates: 0.1, fibre: 0, salt: 0.15, calcium: 160, iron: 0.1, vitaminD: 0 },
  { keys: ["milk"], kcal: 50, protein: 3.5, carbs: 4.8, sugars: 4.8, fat: 1.8, saturates: 1.1, fibre: 0, salt: 0.1, calcium: 120, iron: 0, vitaminD: 0 },
  { keys: ["butter"], kcal: 744, protein: 0.6, carbs: 0.6, sugars: 0.6, fat: 82, saturates: 52, fibre: 0, salt: 1.5, calcium: 18, iron: 0, vitaminD: 0.9 },
  { keys: ["olive oil", "oil"], kcal: 900, protein: 0, carbs: 0, sugars: 0, fat: 100, saturates: 14, fibre: 0, salt: 0, calcium: 0, iron: 0, vitaminD: 0 },
  { keys: ["self-raising flour", "plain flour", "flour"], kcal: 350, protein: 10, carbs: 74, sugars: 1.5, fat: 1.5, saturates: 0.3, fibre: 3, salt: 0.01, calcium: 140, iron: 2, vitaminD: 0 },
  { keys: ["panko", "breadcrumb", "bread"], kcal: 250, protein: 9, carbs: 46, sugars: 3, fat: 2, saturates: 0.5, fibre: 3, salt: 1.0, calcium: 100, iron: 1.5, vitaminD: 0 },
  { keys: ["basmati", "rice"], kcal: 350, protein: 7, carbs: 78, sugars: 0.1, fat: 0.6, saturates: 0.2, fibre: 0.5, salt: 0, calcium: 5, iron: 0.5, vitaminD: 0 },
  { keys: ["orzo", "pasta"], kcal: 350, protein: 12, carbs: 70, sugars: 2, fat: 1.5, saturates: 0.3, fibre: 3, salt: 0.01, calcium: 20, iron: 1.4, vitaminD: 0 },
  { keys: ["potato", "potatoes"], kcal: 80, protein: 2, carbs: 17, sugars: 0.8, fat: 0.1, saturates: 0, fibre: 1.5, salt: 0.02, calcium: 8, iron: 0.4, vitaminD: 0 },
  { keys: ["onion"], kcal: 40, protein: 1.2, carbs: 9, sugars: 6, fat: 0.2, saturates: 0, fibre: 1.5, salt: 0.01, calcium: 25, iron: 0.3, vitaminD: 0 },
  { keys: ["pepper"], kcal: 30, protein: 1, carbs: 5, sugars: 4, fat: 0.3, saturates: 0, fibre: 1.7, salt: 0.01, calcium: 10, iron: 0.4, vitaminD: 0 },
  { keys: ["carrot"], kcal: 40, protein: 0.6, carbs: 8, sugars: 6, fat: 0.2, saturates: 0, fibre: 2.8, salt: 0.08, calcium: 30, iron: 0.3, vitaminD: 0 },
  { keys: ["broccoli"], kcal: 35, protein: 3, carbs: 4, sugars: 2, fat: 0.4, saturates: 0.1, fibre: 2.6, salt: 0.05, calcium: 45, iron: 0.8, vitaminD: 0 },
  { keys: ["green bean"], kcal: 30, protein: 1.8, carbs: 4, sugars: 2.5, fat: 0.2, saturates: 0, fibre: 2.5, salt: 0.01, calcium: 40, iron: 1, vitaminD: 0 },
  { keys: ["pea", "peas", "petits pois"], kcal: 80, protein: 5.5, carbs: 10, sugars: 4, fat: 0.6, saturates: 0.1, fibre: 5, salt: 0.02, calcium: 20, iron: 1.5, vitaminD: 0 },
  { keys: ["chopped tomato", "tomato"], kcal: 20, protein: 1, carbs: 3, sugars: 3, fat: 0.2, saturates: 0, fibre: 1, salt: 0.05, calcium: 12, iron: 0.4, vitaminD: 0 },
  { keys: ["mixed bean", "black bean", "bean"], kcal: 110, protein: 7, carbs: 15, sugars: 1, fat: 0.6, saturates: 0.1, fibre: 6, salt: 0.6, calcium: 50, iron: 2, vitaminD: 0 },
  { keys: ["chickpea"], kcal: 120, protein: 7, carbs: 16, sugars: 1, fat: 2.5, saturates: 0.3, fibre: 5, salt: 0.4, calcium: 45, iron: 1.5, vitaminD: 0 },
  { keys: ["sweetcorn", "sweet corn"], kcal: 80, protein: 2.5, carbs: 15, sugars: 4, fat: 1.2, saturates: 0.2, fibre: 2, salt: 0.3, calcium: 4, iron: 0.5, vitaminD: 0 },
  { keys: ["coconut milk"], kcal: 180, protein: 1.5, carbs: 3, sugars: 2, fat: 18, saturates: 16, fibre: 0.5, salt: 0.05, calcium: 15, iron: 1.5, vitaminD: 0 },
  { keys: ["tortilla", "wrap"], kcal: 300, protein: 8, carbs: 50, sugars: 2, fat: 7, saturates: 2, fibre: 3, salt: 1.2, calcium: 80, iron: 2, vitaminD: 0 },
  { keys: ["baked bean"], kcal: 80, protein: 5, carbs: 12, sugars: 4, fat: 0.5, saturates: 0.1, fibre: 3.5, salt: 0.6, calcium: 45, iron: 1.4, vitaminD: 0 },
  { keys: ["tuna"], kcal: 110, protein: 25, carbs: 0, sugars: 0, fat: 1, saturates: 0.3, fibre: 0, salt: 0.8, calcium: 10, iron: 1, vitaminD: 1.5 },
  { keys: ["ham"], kcal: 110, protein: 18, carbs: 1, sugars: 1, fat: 4, saturates: 1.4, fibre: 0, salt: 2.2, calcium: 8, iron: 0.6, vitaminD: 0.3 },
  { keys: ["avocado"], kcal: 190, protein: 2, carbs: 2, sugars: 0.5, fat: 19, saturates: 4, fibre: 4.5, salt: 0.01, calcium: 12, iron: 0.6, vitaminD: 0 },
  { keys: ["banana"], kcal: 90, protein: 1.1, carbs: 20, sugars: 17, fat: 0.3, saturates: 0.1, fibre: 1.5, salt: 0, calcium: 6, iron: 0.3, vitaminD: 0 },
  { keys: ["apple"], kcal: 50, protein: 0.4, carbs: 12, sugars: 10, fat: 0.1, saturates: 0, fibre: 1.8, salt: 0, calcium: 5, iron: 0.1, vitaminD: 0 },
  { keys: ["honey", "sugar"], kcal: 350, protein: 0, carbs: 90, sugars: 90, fat: 0, saturates: 0, fibre: 0, salt: 0, calcium: 5, iron: 0.2, vitaminD: 0 },
  { keys: ["curry paste", "chipotle"], kcal: 120, protein: 2, carbs: 8, sugars: 5, fat: 8, saturates: 1, fibre: 3, salt: 3, calcium: 30, iron: 1, vitaminD: 0 },
  { keys: ["oat"], kcal: 370, protein: 11, carbs: 60, sugars: 1, fat: 8, saturates: 1.3, fibre: 9, salt: 0.02, calcium: 50, iron: 4, vitaminD: 0 },
  { keys: ["stock"], kcal: 8, protein: 0.5, carbs: 0.5, sugars: 0.3, fat: 0.2, saturates: 0, fibre: 0, salt: 0.7, calcium: 5, iron: 0.1, vitaminD: 0 },
];

const ORDERED = [...FOODS].sort(
  (a, b) => Math.max(...b.keys.map((key) => key.length)) - Math.max(...a.keys.map((key) => key.length)),
);

function matchFood(item: string): Per100 | null {
  const haystack = item.toLowerCase();
  for (const food of ORDERED) {
    if (food.keys.some((key) => haystack.includes(key))) return food;
  }
  return null;
}

function round(value: number, places = 0): number {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

export function estimateNutrition(
  ingredients: Ingredient[],
  servings: number | null,
): Nutrition & { unmatched: string[] } {
  const totals = blankNutrition();
  const unmatched: string[] = [];
  (Object.keys(totals) as (keyof Nutrition)[]).forEach((key) => {
    if (key !== "note") totals[key] = 0;
  });
  for (const ingredient of ingredients) {
    const food = matchFood(ingredient.item);
    const grams = toGrams(ingredient);
    if (!food || grams == null) {
      unmatched.push(ingredient.item);
      continue;
    }
    const scale = grams / 100;
    totals.kcal = (totals.kcal ?? 0) + food.kcal * scale;
    totals.protein_g = (totals.protein_g ?? 0) + food.protein * scale;
    totals.carbs_g = (totals.carbs_g ?? 0) + food.carbs * scale;
    totals.sugars_g = (totals.sugars_g ?? 0) + food.sugars * scale;
    totals.fat_g = (totals.fat_g ?? 0) + food.fat * scale;
    totals.saturates_g = (totals.saturates_g ?? 0) + food.saturates * scale;
    totals.fibre_g = (totals.fibre_g ?? 0) + food.fibre * scale;
    totals.salt_g = (totals.salt_g ?? 0) + food.salt * scale;
    totals.calcium_mg = (totals.calcium_mg ?? 0) + food.calcium * scale;
    totals.iron_mg = (totals.iron_mg ?? 0) + food.iron * scale;
    totals.vitamin_d_ug = (totals.vitamin_d_ug ?? 0) + food.vitaminD * scale;
  }
  const portions = servings && servings > 0 ? servings : 1;
  const per = (value: number | null, places: number) =>
    value == null ? null : round(value / portions, places);
  return {
    kcal: per(totals.kcal, 0),
    protein_g: per(totals.protein_g, 1),
    carbs_g: per(totals.carbs_g, 1),
    sugars_g: per(totals.sugars_g, 1),
    fat_g: per(totals.fat_g, 1),
    saturates_g: per(totals.saturates_g, 1),
    fibre_g: per(totals.fibre_g, 1),
    salt_g: per(totals.salt_g, 2),
    calcium_mg: per(totals.calcium_mg, 0),
    iron_mg: per(totals.iron_mg, 1),
    vitamin_d_ug: per(totals.vitamin_d_ug, 1),
    note: unmatched.length
      ? `Estimate only. These lines were not matched and were left out: ${unmatched.join("; ")}.`
      : "Estimate only, from typical values per 100 g, shared across the servings.",
    unmatched,
  };
}

export function fillNutritionGaps(current: Nutrition | null, estimated: Nutrition): Nutrition {
  const base = current ?? blankNutrition();
  const next = { ...base };
  (Object.keys(blankNutrition()) as (keyof Nutrition)[]).forEach((key) => {
    if (key === "note") return;
    if (next[key] == null && estimated[key] != null) {
      next[key] = estimated[key];
    }
  });
  return next;
}

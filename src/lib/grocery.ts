import { parseAmount } from "@/lib/ingredients";
import type { Ingredient } from "@/lib/types";

type GroceryInput = { title: string; ingredients: Ingredient[] };

export type GroceryLine = {
  key: string;
  item: string;
  unit: string;
  quantity: string;
  recipes: string[];
};

export function buildGrocery(recipes: GroceryInput[]): GroceryLine[] {
  const buckets = new Map<
    string,
    { item: string; unit: string; amounts: (number | string)[]; recipes: Set<string> }
  >();
  for (const recipe of recipes) {
    for (const ingredient of recipe.ingredients) {
      const item = ingredient.item.trim();
      if (!item) continue;
      const unit = ingredient.unit.trim();
      const key = `${unit.toLowerCase()}|${item.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()}`;
      const bucket = buckets.get(key) ?? {
        item,
        unit,
        amounts: [],
        recipes: new Set<string>(),
      };
      const amount = parseAmount(ingredient.quantity);
      bucket.amounts.push(amount == null ? ingredient.quantity || "some" : amount);
      bucket.recipes.add(recipe.title);
      buckets.set(key, bucket);
    }
  }
  return [...buckets.entries()]
    .map(([key, bucket]) => {
      const numbers = bucket.amounts.filter((amount): amount is number => typeof amount === "number");
      const texts = bucket.amounts.filter((amount): amount is string => typeof amount === "string" && amount !== "");
      let quantity = "";
      if (numbers.length === bucket.amounts.filter((amount) => amount !== "" && amount !== "some").length && numbers.length) {
        const sum = numbers.reduce((total, amount) => total + amount, 0);
        quantity = Number.isInteger(sum) ? String(sum) : String(Math.round(sum * 10) / 10);
      } else {
        quantity = [...numbers.map(String), ...texts].filter(Boolean).join(" + ");
      }
      return {
        key,
        item: bucket.item,
        unit: bucket.unit,
        quantity,
        recipes: [...bucket.recipes],
      };
    })
    .sort((a, b) => a.item.localeCompare(b.item, "en-GB"));
}

import type { Ingredient } from "@/lib/types";

const UNITS =
  "kg|g|ml|l|litre|litres|tbsp|tsp|tablespoons?|teaspoons?|pinch(?:es)?|cloves?|tins?|cans?|packs?|pack|sachets?|rashers?|slices?|handfuls?|thumbs?";

export function parseIngredientLine(rawLine: string): Ingredient {
  let raw = rawLine.replace(/^[•·]\s*/, "").trim();
  raw = raw.replace(/^(about|approx\.?|approximately)\s+/i, "");
  const unitMatch = raw.match(
    new RegExp(`^([\\d½¼¾./–\\-\\s]+?)\\s+(${UNITS})\\b\\s*(.*)$`, "i"),
  );
  if (unitMatch) {
    return {
      quantity: tidyQuantity(unitMatch[1]),
      unit: normaliseUnit(unitMatch[2]),
      item: unitMatch[3].replace(/^of\s+/i, "").trim() || raw,
    };
  }
  const count = raw.match(/^(\d+(?:\s*[–\-]\s*\d+)?)\s+(.+)$/);
  if (count) {
    return { quantity: tidyQuantity(count[1]), unit: "", item: count[2].trim() };
  }
  return { quantity: "", unit: "", item: raw };
}

function tidyQuantity(value: string): string {
  return value.replace(/\s+/g, "").replace(/-/g, "–");
}

function normaliseUnit(unit: string): string {
  const value = unit.toLowerCase();
  if (value === "litre" || value === "litres") return "l";
  if (value.startsWith("tablespoon")) return "tbsp";
  if (value.startsWith("teaspoon")) return "tsp";
  if (value.startsWith("pinch")) return "pinch";
  if (value.startsWith("clove")) return "clove";
  if (value === "cans" || value === "can" || value === "tins" || value === "tin") return "tin";
  if (value.startsWith("pack")) return "pack";
  if (value.startsWith("sachet")) return "sachet";
  if (value.startsWith("rasher")) return "rasher";
  if (value.startsWith("slice")) return "slice";
  if (value.startsWith("handful")) return "handful";
  if (value.startsWith("thumb")) return "thumb";
  return value;
}

/** Midpoint of a range, or a single number. Fractions like ½ are accepted. */
export function parseAmount(quantity: string): number | null {
  if (!quantity) return null;
  const cleaned = quantity
    .replace(/½/g, ".5")
    .replace(/¼/g, ".25")
    .replace(/¾/g, ".75")
    .replace(/\s/g, "");
  const range = cleaned.match(/^(\d+(?:\.\d+)?)[–\-](\d+(?:\.\d+)?)$/);
  if (range) return (Number(range[1]) + Number(range[2])) / 2;
  const single = cleaned.match(/^(\d+(?:\.\d+)?)$/);
  if (single) return Number(single[1]);
  return null;
}

/** Approximate grams, for the nutrition estimate only. ml is treated as grams. */
export function toGrams(ingredient: Ingredient): number | null {
  const amount = parseAmount(ingredient.quantity);
  if (amount == null) return null;
  switch (ingredient.unit) {
    case "kg":
      return amount * 1000;
    case "g":
      return amount;
    case "l":
      return amount * 1000;
    case "ml":
      return amount;
    case "tbsp":
      return amount * 15;
    case "tsp":
      return amount * 5;
    case "tin":
      return amount * 400;
    case "rasher":
      return amount * 25;
    case "slice":
      return amount * 40;
    case "clove":
      return amount * 5;
    case "":
      if (/egg/.test(ingredient.item)) return amount * 60;
      if (/wrap|tortilla/.test(ingredient.item)) return amount * 60;
      if (/breast/.test(ingredient.item)) return amount * 180;
      if (/thigh/.test(ingredient.item)) return amount * 150;
      if (/sausage/.test(ingredient.item)) return amount * 60;
      return null;
    default:
      return null;
  }
}

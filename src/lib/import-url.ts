import { parseIngredientLine } from "@/lib/ingredients";
import { estimateNutrition } from "@/lib/nutrition";
import { blankNutrition, type Ingredient, type Nutrition, type SourceKind } from "@/lib/types";
import { fetchPublic } from "@/lib/fetch-url";

export type ImportedRecipe = {
  title: string;
  description: string;
  sourceKind: SourceKind | null;
  sourceLabel: string;
  sourceUrl: string;
  servings: number | null;
  prepMinutes: number | null;
  cookMinutes: number | null;
  ingredients: Ingredient[];
  steps: string[];
  tags: string[];
  imageUrl: string | null;
  nutrition: Nutrition;
  nutritionSource: "jsonld" | "estimated" | "manual";
};

export function parseRecipeHtml(html: string, url: string): ImportedRecipe {
  const recipe = findRecipe(html);
  if (!recipe) {
    return {
      title: "",
      description: "",
      sourceKind: "url",
      sourceLabel: new URL(url).hostname.replace(/^www\./, ""),
      sourceUrl: url,
      servings: null,
      prepMinutes: null,
      cookMinutes: null,
      ingredients: [],
      steps: [],
      tags: [],
      imageUrl: null,
      nutrition: blankNutrition(),
      nutritionSource: "manual",
    };
  }
  const ingredients = asStrings(recipe.recipeIngredient).map(parseIngredientLine);
  const steps = readSteps(recipe.recipeInstructions);
  const nutrition = readNutrition(recipe.nutrition);
  const hasJsonLdNutrition = nutrition.kcal != null || nutrition.protein_g != null;
  const servings = readServings(recipe.recipeYield ?? recipe.yield);
  const estimated = estimateNutrition(ingredients, servings);
  const merged = hasJsonLdNutrition ? { ...estimated, ...defined(nutrition) } : estimated;
  return {
    title: text(recipe.name),
    description: text(recipe.description),
    sourceKind: "url",
    sourceLabel: text(recipe.author?.name ?? recipe.author) || new URL(url).hostname.replace(/^www\./, ""),
    sourceUrl: url,
    servings,
    prepMinutes: readDuration(text(recipe.prepTime)),
    cookMinutes: readDuration(text(recipe.cookTime)),
    ingredients,
    steps,
    tags: asStrings(recipe.recipeCategory)
      .concat(asStrings(recipe.keywords).flatMap((keyword) => keyword.split(",")))
      .map((tag) => tag.trim())
      .filter(Boolean),
    imageUrl: readImage(recipe.image),
    nutrition: {
      kcal: merged.kcal,
      protein_g: merged.protein_g,
      carbs_g: merged.carbs_g,
      sugars_g: merged.sugars_g,
      fat_g: merged.fat_g,
      saturates_g: merged.saturates_g,
      fibre_g: merged.fibre_g,
      salt_g: merged.salt_g,
      calcium_mg: merged.calcium_mg,
      iron_mg: merged.iron_mg,
      vitamin_d_ug: merged.vitamin_d_ug,
      note: hasJsonLdNutrition
        ? "Calories and macros came from the page where they were published. Missing nutrients were estimated."
        : estimated.note,
    },
    nutritionSource: hasJsonLdNutrition ? "jsonld" : ingredients.length ? "estimated" : "manual",
  };
}

export async function importRecipeFromUrl(url: string): Promise<ImportedRecipe> {
  const { body, contentType } = await fetchPublic(url, "text/html,application/xhtml+xml");
  if (!contentType.includes("html") && !contentType.includes("text") && !contentType.includes("json")) {
    throw new Error("That page isn't HTML, so the recipe couldn't be read. Type it in instead.");
  }
  return parseRecipeHtml(body.toString("utf8"), url);
}

function defined(nutrition: Nutrition): Partial<Nutrition> {
  const next: Partial<Nutrition> = {};
  (Object.keys(blankNutrition()) as (keyof Nutrition)[]).forEach((key) => {
    if (key === "note") return;
    if (nutrition[key] != null) next[key] = nutrition[key];
  });
  return next;
}

function findRecipe(html: string): Record<string, any> | null {
  const blocks = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  for (const block of blocks) {
    try {
      const parsed = JSON.parse(block[1].trim());
      const found = walk(parsed);
      if (found) return found;
    } catch {
      continue;
    }
  }
  return null;
}

function walk(node: unknown): Record<string, any> | null {
  if (!node) return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = walk(item);
      if (found) return found;
    }
    return null;
  }
  if (typeof node !== "object") return null;
  const record = node as Record<string, any>;
  const type = record["@type"];
  const types = Array.isArray(type) ? type : [type];
  if (types.some((item) => String(item).toLowerCase() === "recipe")) return record;
  if (record["@graph"]) return walk(record["@graph"]);
  return null;
}

function text(value: unknown): string {
  if (typeof value === "string") return value.replace(/\s+/g, " ").trim();
  if (Array.isArray(value)) return text(value[0]);
  if (value && typeof value === "object" && "name" in value) return text((value as { name: unknown }).name);
  return "";
}

function asStrings(value: unknown): string[] {
  if (!value) return [];
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(asStrings);
  return [];
}

function readSteps(value: unknown): string[] {
  if (!value) return [];
  if (typeof value === "string") return [value.trim()];
  if (Array.isArray(value)) return value.flatMap(readSteps);
  if (typeof value === "object") {
    const record = value as Record<string, unknown>;
    if (record.itemListElement) return readSteps(record.itemListElement);
    if (typeof record.text === "string") return [record.text.trim()];
  }
  return [];
}

function readServings(value: unknown): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (typeof raw === "number") return raw;
  if (typeof raw !== "string") return null;
  const match = raw.match(/(\d+)/);
  return match ? Number(match[1]) : null;
}

function readDuration(value: string): number | null {
  const match = value.match(/PT(?:(\d+)H)?(?:(\d+)M)?/i);
  if (!match) return null;
  return Number(match[1] ?? 0) * 60 + Number(match[2] ?? 0) || null;
}

function readImage(value: unknown): string | null {
  if (!value) return null;
  if (typeof value === "string" && value.startsWith("http")) return value;
  if (Array.isArray(value)) return readImage(value[0]);
  if (typeof value === "object" && value && "url" in value) return readImage((value as { url: unknown }).url);
  return null;
}

function readNutrition(value: unknown): Nutrition {
  const nutrition = blankNutrition();
  if (!value || typeof value !== "object") return nutrition;
  const record = value as Record<string, unknown>;
  nutrition.kcal = numberFrom(record.calories);
  nutrition.protein_g = numberFrom(record.proteinContent);
  nutrition.carbs_g = numberFrom(record.carbohydrateContent);
  nutrition.sugars_g = numberFrom(record.sugarContent);
  nutrition.fat_g = numberFrom(record.fatContent);
  nutrition.saturates_g = numberFrom(record.saturatedFatContent);
  nutrition.fibre_g = numberFrom(record.fiberContent);
  const sodium = labelledNumber(record.sodiumContent);
  if (sodium) {
    const grams = sodium.unit === "mg" ? sodium.value / 1000 : sodium.value;
    nutrition.salt_g = Math.round(grams * 2.5 * 100) / 100;
  }
  return nutrition;
}

function numberFrom(value: unknown): number | null {
  return labelledNumber(value)?.value ?? null;
}

function labelledNumber(value: unknown): { value: number; unit: string } | null {
  if (typeof value === "number") return { value, unit: "" };
  if (typeof value !== "string") return null;
  const match = value.replace(/,/g, "").match(/([\d.]+)\s*([a-zµ%]*)/i);
  if (!match) return null;
  return { value: Number(match[1]), unit: match[2].toLowerCase() };
}

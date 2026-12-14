import { nutrientFields, webAddress } from "./recipe-fields";
import type { RecipeInput } from "./service";
import { blankNutrition, type RecipeStatus, type SourceKind } from "./types";

export type RecipeDraft = Partial<RecipeInput> & { notice?: string };
export type Problems = Record<string, string>;

/** Read on submit so partial numbers, fractions and caret positions survive every keystroke. */
export function readRecipeForm(data: FormData, initial: RecipeDraft) {
  const errors: Problems = {};
  function text(name: string, limit?: number) {
    const value = String(data.get(name) ?? "").trim();
    if (limit && value.length > limit) errors[name] = `Use up to ${limit} characters.`;
    return value;
  }
  function number(name: string, minimum = 0, integer = false) {
    const raw = text(name);
    if (!raw) return null;
    const value = Number(raw);
    if (!/^\d*\.?\d+$/.test(raw) || !Number.isFinite(value) || value < minimum ||
        (integer && (!Number.isInteger(value) || value > 2147483647))) {
      errors[name] = integer
        ? `Enter a whole number of ${minimum} or more.`
        : "Enter a positive number or zero, such as 0.5.";
    }
    return value;
  }

  const title = text("title", 180);
  if (!title) errors.title = "Enter a recipe title.";
  const tags = [...new Set(text("tags").split(",").map(tag => tag.trim()).filter(Boolean))];
  if (tags.length > 24) errors.tags = "Use up to 24 different tags.";
  const sourceUrl = text("sourceUrl");
  if (sourceUrl && !webAddress(sourceUrl)) errors.sourceUrl = "Enter a web address starting with https:// or http://.";

  const ingredients = data.getAll("row").flatMap(id => {
    const quantity = text(`quantity-${id}`, 40);
    const unit = text(`unit-${id}`, 20);
    const item = text(`item-${id}`, 240);
    if (!item && (quantity || unit)) errors[`item-${id}`] = "Name this ingredient or remove the row.";
    return item ? [{ quantity, unit, item }] : [];
  });

  const nutrition = blankNutrition();
  for (const [key] of nutrientFields) nutrition[key] = number(key);
  const note = text("nutritionNote", 500);
  if (note) nutrition.note = note;
  const hasNutrition = note || nutrientFields.some(([key]) => nutrition[key] != null);

  const images = initial.images?.map(({ mediaId }, index) => ({
    mediaId, alt: text(`alt-${index}`) || undefined, credit: text(`credit-${index}`) || undefined,
  }));
  const recipe: RecipeInput = {
    title,
    description: text("description"),
    status: text("status") as RecipeStatus,
    tags,
    servings: number("servings", 1, true),
    servingsLabel: text("servingsLabel"),
    prepMinutes: number("prepMinutes", 0, true),
    cookMinutes: number("cookMinutes", 0, true),
    ingredients,
    steps: text("steps").split("\n").map(step => step.trim()).filter(Boolean),
    edwardPlain: text("edwardPlain"),
    notes: text("notes"),
    sourceKind: (text("sourceKind") || null) as SourceKind | null,
    sourceLabel: text("sourceLabel"),
    sourceUrl,
    nutrition: hasNutrition ? nutrition : null,
    nutritionSource: hasNutrition ? initial.nutritionSource || "manual" : null,
    images,
  };
  return { recipe, errors };
}

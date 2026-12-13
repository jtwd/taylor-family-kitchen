import { parseIngredientLine } from "@/lib/ingredients";
import type { Ingredient, RecipeStatus, SourceKind } from "@/lib/types";

type Element = {
  style?: string;
  text?: string;
  cells?: { text: string }[];
};

export type LibraryRating = { name: "James" | "Carla" | "Edward"; score: number };

export type ParsedRecipe = {
  slug: string;
  title: string;
  status: RecipeStatus;
  sourceKind: SourceKind | null;
  sourceLabel: string | null;
  sourceUrl: string | null;
  servings: number | null;
  servingsLabel: string | null;
  prepMinutes: number | null;
  cookMinutes: number | null;
  ingredients: Ingredient[];
  steps: string[];
  tags: string[];
  edwardPlain: string | null;
  unscoredNote: string | null;
  notes: string | null;
  nutritionLabel: string | null;
  kcal: number | null;
  protein: number | null;
  ratings: LibraryRating[];
};

const SECTIONS: Record<string, RecipeStatus> = {
  "Our favourites": "favourite",
  "Trying this week": "trying",
  "Would like to try": "would_like",
};

export function parseLibraryExport(document: { elements: Element[] }): ParsedRecipe[] {
  const recipes: ParsedRecipe[] = [];
  let section: RecipeStatus | null = null;
  let current: Draft | null = null;
  let mode: "none" | "ingredients" | "steps" = "none";
  let skippingIndex = false;

  const flush = () => {
    if (current && section) recipes.push(finish(current, section));
    current = null;
    mode = "none";
  };

  for (const element of document.elements) {
    if (element.cells) {
      if (current && !skippingIndex) {
        current.cells.push(...element.cells.map((cell) => cell.text ?? ""));
      }
      continue;
    }
    const text = (element.text ?? "").trim();
    if (element.style === "HEADING_1") {
      skippingIndex = false;
      flush();
      if (SECTIONS[text]) section = SECTIONS[text];
      continue;
    }
    if (element.style === "HEADING_2") {
      flush();
      if (text === "Index") {
        skippingIndex = true;
        continue;
      }
      skippingIndex = false;
      current = {
        title: text,
        cells: [],
        ingredientLines: [],
        steps: [],
        edward: null,
        notes: [],
      };
      continue;
    }
    if (skippingIndex || !current || !text) continue;
    if (text === "Ingredients") {
      mode = "ingredients";
      continue;
    }
    if (text === "Method") {
      mode = "steps";
      continue;
    }
    if (text.startsWith("•") || text.startsWith("·")) {
      const line = text.replace(/^[•·]\s*/, "").trim();
      if (mode === "ingredients") current.ingredientLines.push(line);
      else if (mode === "steps") current.steps.push(line);
      continue;
    }
    if (text.startsWith("Edward:")) current.edward = text;
    else current.notes.push(text);
  }
  flush();
  return recipes;
}

type Draft = {
  title: string;
  cells: string[];
  ingredientLines: string[];
  steps: string[];
  edward: string | null;
  notes: string[];
};

function finish(draft: Draft, status: RecipeStatus): ParsedRecipe {
  const meta = pairs(draft.cells);
  const tags = (meta.Tags ?? "")
    .split("·")
    .map((tag) => tag.trim())
    .filter(Boolean);
  const cuisine = (meta.Cuisine ?? "").trim();
  if (cuisine && !tags.some((tag) => tag.toLowerCase() === cuisine.toLowerCase())) {
    tags.unshift(cuisine);
  }
  if (tags.some((tag) => tag.toLowerCase() === "veggie") && !tags.some((tag) => tag.toLowerCase() === "vegetarian")) {
    tags.push("vegetarian");
  }
  const source = readSource(meta.Source ?? "", meta.From ?? "");
  const time = readTime(meta.Time ?? "");
  const portion = meta["Per adult portion"] ?? "";
  const notes = [...draft.notes];
  if (meta.Status && !/awaiting james and carla/i.test(meta.Status)) notes.push(meta.Status);
  const blob = [draft.edward, ...notes].filter(Boolean).join("\n");
  const ratings = readRatings(meta.Ratings ?? "").filter((rating) => rating.score != null) as LibraryRating[];
  return {
    slug: slugify(draft.title),
    title: draft.title,
    status,
    sourceKind: source.kind,
    sourceLabel: source.label,
    sourceUrl: source.url,
    servings: firstNumber(meta.Serves ?? ""),
    servingsLabel: meta.Serves?.trim() || null,
    prepMinutes: time.prep,
    cookMinutes: time.cook,
    ingredients: draft.ingredientLines.map(parseIngredientLine),
    steps: draft.steps,
    tags,
    edwardPlain: draft.edward,
    unscoredNote: /hasn't scored/i.test(blob) ? "Edward likes it, and hasn't scored it." : null,
    notes: notes.join("\n\n") || null,
    nutritionLabel: portion || null,
    kcal: readMacro(portion, /([\d,]+)\s*kcal/i),
    protein: readMacro(portion, /([\d,.]+)\s*g\s*protein/i),
    ratings,
  };
}

function pairs(cells: string[]): Record<string, string> {
  const map: Record<string, string> = {};
  for (let index = 0; index < cells.length - 1; index += 2) {
    const key = cells[index].trim();
    const value = cells[index + 1].trim();
    if (key) map[key] = value;
  }
  return map;
}

function readSource(source: string, from: string): {
  kind: SourceKind | null;
  label: string | null;
  url: string | null;
} {
  const bits = [source, from]
    .map((bit) => bit.trim())
    .filter((bit) => bit && bit !== "–" && bit !== "-" && bit !== "—");
  if (!bits.length) return { kind: null, label: null, url: null };
  const combined = bits.join(" · ");
  const url = combined.match(/https?:\/\/\S+/)?.[0]?.replace(/[).,]+$/, "") ?? null;
  const label = combined
    .replace(url ?? "", "")
    .replace(/\s*:\s*$/, "")
    .replace(/\s+·\s*$/, "")
    .trim();
  let kind: SourceKind | null = null;
  if (url) kind = "url";
  else if (/nigella|episode|series/i.test(combined)) kind = "tv";
  return { kind, label: label || null, url };
}

function readTime(value: string): { prep: number | null; cook: number | null } {
  const prepMatch = value.match(/(\d+)\s*min\s*prep/i);
  const prep = prepMatch ? Number(prepMatch[1]) : null;
  const hours = value.match(/(\d+)\s*hours?/i);
  const hourMinutes = value.match(/(\d+)\s*hr(?:\s*(\d+))?/i);
  if (hours) return { prep, cook: Number(hours[1]) * 60 };
  if (hourMinutes) {
    return { prep, cook: Number(hourMinutes[1]) * 60 + (hourMinutes[2] ? Number(hourMinutes[2]) : 0) };
  }
  const minutes = [...value.matchAll(/(\d+)\s*min/gi)].map((match) => Number(match[1]));
  const cook = minutes.slice(prepMatch ? 1 : 0).reduce((sum, item) => sum + item, 0);
  return { prep, cook: cook || null };
}

function readRatings(value: string): { name: "James" | "Carla" | "Edward"; score: number | null }[] {
  const ratings: { name: "James" | "Carla" | "Edward"; score: number | null }[] = [];
  for (const part of value.split("·")) {
    const match = part.trim().match(/^(James|Carla|Edward)\s+(.+)$/);
    if (!match) continue;
    const name = match[1] as "James" | "Carla" | "Edward";
    const raw = match[2].trim();
    let score: number | null = null;
    if (raw === "✗" || raw.toLowerCase() === "x") score = 0;
    else if (/^[123]$/.test(raw)) score = Number(raw);
    ratings.push({ name, score });
  }
  return ratings;
}

function readMacro(value: string, pattern: RegExp): number | null {
  const match = value.match(pattern);
  if (!match) return null;
  return Number(match[1].replace(/,/g, ""));
}

function firstNumber(value: string): number | null {
  const match = value.match(/(\d+)/);
  return match ? Number(match[1]) : null;
}

export function slugify(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

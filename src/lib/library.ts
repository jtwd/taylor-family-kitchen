import type { listRecipes } from "./service";
import { LIBRARY_STATUSES, SCORE_LABEL, type RecipeStatus } from "./types";

export type LibraryQuery = {
  q?: string;
  tag?: string;
  status?: string;
  person?: string;
  score?: string;
  layout?: string;
};

export function normaliseQuery(query: LibraryQuery) {
  function value(input?: string) {
    return typeof input === "string" ? input.trim() : "";
  }
  const status = value(query.status) as RecipeStatus;
  const score = value(query.score);
  return {
    q: value(query.q).slice(0, 80),
    tag: value(query.tag),
    status: LIBRARY_STATUSES.includes(status) ? status : "",
    person: value(query.person),
    score: ["0", "1", "2", "3", "unrated"].includes(score) ? score : "",
    layout: value(query.layout) === "list" ? "list" : "",
  };
}

export function libraryUrl(query: LibraryQuery) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(query)) if (value) params.set(name, value);
  return params.size ? `/recipes?${params}` : "/recipes";
}

export function scoreLabel(score: string) {
  return score === "unrated" ? "Not rated" : SCORE_LABEL[Number(score)];
}

export type LibraryRecipe = Awaited<ReturnType<typeof listRecipes>>[number];

type Rating = Pick<LibraryRecipe["ratings"][number], "userId" | "score">;

export function matchesRating(recipe: { ratings: Rating[] }, person: string, score: string) {
  if (!score) return true;
  const ratings = recipe.ratings.filter(r => !person || r.userId === person);
  if (score === "unrated") return ratings.length === 0;
  return ratings.some(r => String(r.score) === score);
}

export function cookingTime(prep: number | null, cook: number | null) {
  if (prep == null || cook == null) return null;
  const minutes = prep + cook;
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} hr${minutes % 60 ? " " + minutes % 60 + " min" : ""}` : `${minutes} min`;
}

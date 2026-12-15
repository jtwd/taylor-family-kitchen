import { and, asc, desc, eq, gte, ilike, inArray, ne, or, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { Actor, assertCan, HttpError } from "@/lib/access";
import { fetchPublic } from "@/lib/fetch-url";
import { buildGrocery } from "@/lib/grocery";
import { asBound, recommendedFor, sameGoal, type NutritionGoal } from "@/lib/goals";
import { matchPeople } from "@/lib/meals";
import { estimateNutrition, fillNutritionGaps } from "@/lib/nutrition";
import { slugify } from "@/lib/parse-library";
import {
  blankNutrition,
  isRole,
  LIBRARY_STATUSES,
  MEALS,
  SOURCE_KINDS,
  type Ingredient,
  type Meal,
  type Nutrition,
  type RecipeStatus,
  type Role,
  type SourceKind,
} from "@/lib/types";
import { isEdwardWeek, isMonday, londonToday, mondayOnOrBefore, weekRelation } from "@/lib/weeks";
import { db } from "@/db";
import {
  allowlist,
  edwardTweaks,
  groceryChecks,
  mealPlans,
  mealSlotPeople,
  mealSlots,
  media,
  nutritionGoals,
  planDays,
  planSuggestions,
  ratings,
  recipeImages,
  recipes,
  session,
  user,
} from "@/db/schema";

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);

export async function pageActor() {
  try {
    return await requireActor();
  } catch (error) {
    if (error instanceof HttpError && error.status === 401) redirect("/sign-in");
    throw error;
  }
}

export async function requireActor(): Promise<Extract<Actor, { kind: "user" }>> {
  const result = await auth.api.getSession({ headers: await headers() });
  if (!result) throw new HttpError(401, "Sign in required.");
  const role = (result.user as { role?: string }).role;
  if (!isRole(role)) throw new HttpError(403, "You can't do that.");
  return { kind: "user", id: result.user.id, role, name: result.user.name };
}

export async function saveMedia(bytes: Buffer, mime: string) {
  const type = mime.split(";")[0].trim().toLowerCase();
  if (!IMAGE_TYPES.has(type)) throw new HttpError(400, "Use a JPEG, PNG, WEBP or GIF.");
  if (bytes.byteLength > 6_000_000) throw new HttpError(400, "That photo is larger than 6 MB.");
  const rows = await db.insert(media).values({ mime: type, bytes }).returning({ id: media.id });
  return rows[0].id;
}

export async function readMedia(id: number) {
  const rows = await db
    .select({ mime: media.mime, bytes: media.bytes })
    .from(media)
    .where(eq(media.id, id))
    .limit(1);
  return rows[0] ?? null;
}

async function uniqueSlug(title: string, exceptId?: number) {
  const base = slugify(title) || "recipe";
  let slug = base;
  let n = 2;
  for (;;) {
    const rows = await db.select({ id: recipes.id }).from(recipes).where(eq(recipes.slug, slug)).limit(1);
    if (!rows.length || rows[0].id === exceptId) return slug;
    slug = `${base}-${n++}`;
  }
}

export type RecipeInput = {
  title: string;
  description?: string | null;
  sourceKind?: SourceKind | null;
  sourceLabel?: string | null;
  sourceUrl?: string | null;
  servings?: number | null;
  servingsLabel?: string | null;
  prepMinutes?: number | null;
  cookMinutes?: number | null;
  ingredients?: Ingredient[];
  steps?: string[];
  tags?: string[];
  edwardPlain?: string | null;
  notes?: string | null;
  nutrition?: Partial<Nutrition> | null;
  nutritionSource?: string | null;
  status?: RecipeStatus;
  images?: { mediaId: number; alt?: string; credit?: string }[];
};

function cleanRecipe(input: RecipeInput, actor: Actor, creating: boolean) {
  const title = (input.title ?? "").trim();
  if (!title) throw new HttpError(400, "A recipe needs a title.");
  if (input.sourceKind && !SOURCE_KINDS.includes(input.sourceKind)) {
    throw new HttpError(400, "Source must be a link, a TV show, a cookbook, or your own.");
  }
  let status: RecipeStatus = creating ? "proposed" : "would_like";
  if (input.status) {
    if (!LIBRARY_STATUSES.includes(input.status)) throw new HttpError(400, "That isn't a library status.");
    if (actor.kind === "user" && input.status === "proposed") {
      throw new HttpError(403, "Only Chef proposes recipes. Save it straight into the library.");
    }
    status = input.status;
  } else if (actor.kind === "user") {
    status = "would_like";
  }
  const ingredients = (input.ingredients ?? [])
    .map((item) => ({
      quantity: String(item.quantity ?? "").slice(0, 40),
      unit: String(item.unit ?? "").slice(0, 20),
      item: String(item.item ?? "").trim().slice(0, 240),
    }))
    .filter((item) => item.item);
  const nutrition = normaliseNutrition(input.nutrition);
  return {
    title: title.slice(0, 180),
    description: empty(input.description),
    sourceKind: input.sourceKind ?? null,
    sourceLabel: empty(input.sourceLabel),
    sourceUrl: empty(input.sourceUrl),
    servings: intOrNull(input.servings),
    servingsLabel: empty(input.servingsLabel),
    prepMinutes: intOrNull(input.prepMinutes),
    cookMinutes: intOrNull(input.cookMinutes),
    ingredients,
    steps: (input.steps ?? []).map((step) => String(step).trim()).filter(Boolean),
    tags: [...new Set((input.tags ?? []).map((tag) => tag.trim()).filter(Boolean))].slice(0, 24),
    edwardPlain: empty(input.edwardPlain),
    notes: empty(input.notes),
    nutrition,
    nutritionSource: input.nutritionSource ?? (nutrition ? "manual" : null),
    status,
  };
}

export async function createRecipe(actor: Actor, input: RecipeInput) {
  assertCan(actor, "addRecipe");
  const data = cleanRecipe(input, actor, true);
  const slug = await uniqueSlug(data.title);
  const rows = await db
    .insert(recipes)
    .values({
      ...data,
      slug,
      fromLibrary: false,
      proposedBy: actor.kind === "chef" ? "chef" : actor.id,
    })
    .returning({ id: recipes.id, slug: recipes.slug, status: recipes.status });
  await attachImages(rows[0].id, input.images ?? []);
  return rows[0];
}

export async function updateRecipe(actor: Actor, id: number, input: RecipeInput) {
  assertCan(actor, "editRecipe");
  const existing = await mustRecipe(id);
  const data = cleanRecipe({ ...input, title: input.title || existing.title, status: input.status ?? (existing.status as RecipeStatus) }, actor, false);
  const slug = input.title ? await uniqueSlug(data.title, id) : existing.slug;
  await db
    .update(recipes)
    .set({ ...data, slug, updatedAt: new Date() })
    .where(eq(recipes.id, id));
  if (input.images) {
    await db.delete(recipeImages).where(eq(recipeImages.recipeId, id));
    await attachImages(id, input.images);
  }
  return { id, slug, status: data.status };
}

export async function deleteRecipe(actor: Actor, id: number) {
  assertCan(actor, "deleteRecipe");
  await mustRecipe(id);
  await db.delete(recipes).where(eq(recipes.id, id));
}

export async function decideRecipe(actor: Actor, id: number, approve: boolean, status?: RecipeStatus) {
  assertCan(actor, "decideRecipe");
  const recipe = await mustRecipe(id);
  if (recipe.status !== "proposed") throw new HttpError(409, "That recipe isn't waiting for approval.");
  const next = approve ? (status && status !== "proposed" ? status : "would_like") : "dropped";
  await db.update(recipes).set({ status: next, updatedAt: new Date() }).where(eq(recipes.id, id));
  return { id, status: next };
}

export async function setRating(actor: Actor, recipeId: number, score: number | null) {
  assertCan(actor, "rate");
  if (actor.kind !== "user") throw new HttpError(403, "Chef doesn't rate meals.");
  const recipe = await mustRecipe(recipeId);
  if (recipe.status === "proposed") throw new HttpError(403, "That recipe isn't in the library yet.");
  if (score == null) {
    await db.delete(ratings).where(and(eq(ratings.recipeId, recipeId), eq(ratings.userId, actor.id)));
    return;
  }
  if (![0, 1, 2, 3].includes(score)) throw new HttpError(400, "Rate it 1, 2, 3, or doesn't like.");
  await db
    .insert(ratings)
    .values({ recipeId, userId: actor.id, score, origin: "member", updatedAt: new Date() })
    .onConflictDoUpdate({
      target: [ratings.recipeId, ratings.userId],
      set: { score, origin: "member", updatedAt: new Date() },
    });
}

export async function estimateAndStore(actor: Actor, id: number) {
  assertCan(actor, "editRecipe");
  const recipe = await mustRecipe(id);
  const estimated = estimateNutrition(recipe.ingredients, recipe.servings);
  const nutrition = fillNutritionGaps(recipe.nutrition, estimated);
  nutrition.note = estimated.note;
  await db
    .update(recipes)
    .set({
      nutrition,
      nutritionSource: recipe.nutritionSource === "library" ? "library" : "estimated",
      updatedAt: new Date(),
    })
    .where(eq(recipes.id, id));
  return nutrition;
}

export async function addImage(actor: Actor, recipeId: number, mediaId: number, credit?: string) {
  assertCan(actor, "editRecipe");
  await mustRecipe(recipeId);
  const found = await db.select({ id: media.id }).from(media).where(eq(media.id, mediaId)).limit(1);
  if (!found.length) throw new HttpError(404, "That photo isn't there.");
  const position = await db
    .select({ position: recipeImages.position })
    .from(recipeImages)
    .where(eq(recipeImages.recipeId, recipeId))
    .orderBy(desc(recipeImages.position))
    .limit(1);
  await db.insert(recipeImages).values({
    recipeId,
    mediaId,
    credit: credit ?? null,
    position: (position[0]?.position ?? -1) + 1,
  });
}

export async function addImageFromUrl(actor: Actor, recipeId: number, url: string) {
  assertCan(actor, "editRecipe");
  const fetched = await fetchPublic(url, "image/jpeg,image/png,image/webp,image/gif");
  const mediaId = await saveMedia(fetched.body, fetched.contentType || "image/jpeg");
  await addImage(actor, recipeId, mediaId, url);
  return mediaId;
}

/** Page-only metadata keeps filter options stable without changing either recipes API. */
export async function libraryIndex(actor: Actor) {
  return db
    .select({ id: recipes.id, tags: recipes.tags, prepMinutes: recipes.prepMinutes, cookMinutes: recipes.cookMinutes })
    .from(recipes)
    .where(actor.kind === "user" && actor.role === "child" ? ne(recipes.status, "proposed") : undefined);
}

export async function listRecipes(actor: Actor, filters: {
  q?: string;
  tag?: string;
  status?: string;
  personId?: string;
  score?: string;
}) {
  const hideProposed = actor.kind === "chef" ? false : actor.role === "child" || filters.status !== "proposed";
  const conditions = [];
  if (filters.status && LIBRARY_STATUSES.includes(filters.status as RecipeStatus)) {
    if (filters.status === "proposed" && actor.kind === "user" && actor.role === "child") {
      throw new HttpError(403, "You can't do that.");
    }
    conditions.push(eq(recipes.status, filters.status));
  } else if (hideProposed) {
    conditions.push(ne(recipes.status, "proposed"));
    conditions.push(ne(recipes.status, "dropped"));
  }
  if (filters.tag) conditions.push(sql`${recipes.tags} @> ARRAY[${filters.tag}]::text[]`);
  if (filters.q) {
    const like = `%${filters.q.slice(0, 80).replace(/[%_\\]/g, "")}%`;
    conditions.push(
      or(
        ilike(recipes.title, like),
        ilike(recipes.description, like),
        ilike(recipes.edwardPlain, like),
        sql`${recipes.ingredients}::text ilike ${like}`,
      ),
    );
  }
  const rows = await db
    .select({
      id: recipes.id,
      slug: recipes.slug,
      title: recipes.title,
      status: recipes.status,
      tags: recipes.tags,
      nutrition: recipes.nutrition,
      description: recipes.description,
    })
    .from(recipes)
    .where(conditions.length ? and(...conditions) : undefined)
    .orderBy(recipes.title);
  const ids = rows.map((row) => row.id);
  const imageRows = ids.length
    ? await db
        .select({
          recipeId: recipeImages.recipeId,
          mediaId: recipeImages.mediaId,
          position: recipeImages.position,
        })
        .from(recipeImages)
        .where(inArray(recipeImages.recipeId, ids))
        .orderBy(recipeImages.position)
    : [];
  const ratingRows = ids.length
    ? await db.select().from(ratings).where(inArray(ratings.recipeId, ids))
    : [];
  let filtered = rows;
  if (filters.personId && filters.score) {
    filtered = rows.filter((row) => {
      const mine = ratingRows.filter((rating) => rating.recipeId === row.id && rating.userId === filters.personId);
      if (filters.score === "unrated") return mine.length === 0;
      return mine.some((rating) => String(rating.score) === filters.score);
    });
  }
  return filtered.map((row) => ({
    ...row,
    imageId: imageRows.find((image) => image.recipeId === row.id)?.mediaId ?? null,
    ratings: ratingRows.filter((rating) => rating.recipeId === row.id),
  }));
}

export async function getRecipe(actor: Actor, id: number) {
  const recipe = await mustRecipe(id);
  if (recipe.status === "proposed" && actor.kind === "user" && actor.role === "child") {
    throw new HttpError(404, "That recipe isn't in the library.");
  }
  const images = await db
    .select()
    .from(recipeImages)
    .where(eq(recipeImages.recipeId, id))
    .orderBy(recipeImages.position);
  const scoreRows = await db.select().from(ratings).where(eq(ratings.recipeId, id));
  const people = await db.select({ id: user.id, name: user.name, role: user.role }).from(user).orderBy(user.name);
  return { recipe, images, ratings: scoreRows, people };
}

export async function createPlan(actor: Actor, input: {
  weekStart: string;
  status?: "draft" | "proposed";
  nutritionNotes?: string | null;
  deckFigures?: string | null;
  shopNote?: string | null;
  edwardWeek?: boolean;
  tweaks?: string[];
  slots?: SlotInput[];
  days?: DayInput[];
}) {
  assertCan(actor, "createPlan");
  if (!isMonday(input.weekStart)) throw new HttpError(400, "The week has to start on a Monday.");
  const status = input.status ?? (actor.kind === "chef" ? "proposed" : "draft");
  if (status !== "draft" && status !== "proposed") {
    throw new HttpError(403, "A new plan starts as a draft or a proposal. James approves it afterwards.");
  }
  const existing = await db.select({ id: mealPlans.id }).from(mealPlans).where(eq(mealPlans.weekStart, input.weekStart));
  if (existing.length) throw new HttpError(409, "There's already a plan for that week.");
  const inserted = await db
    .insert(mealPlans)
    .values({
      weekStart: input.weekStart,
      status,
      edwardWeek: input.edwardWeek ?? isEdwardWeek(input.weekStart),
      nutritionNotes: input.nutritionNotes ?? null,
      deckFigures: input.deckFigures ?? null,
      shopNote: input.shopNote ?? null,
      createdBy: actor.kind === "chef" ? "chef" : actor.id,
    })
    .returning({ id: mealPlans.id });
  const planId = inserted[0].id;
  await writeDays(planId, input.days ?? []);
  await writeSlots(planId, input.slots ?? [], input.edwardWeek ?? isEdwardWeek(input.weekStart));
  for (const [position, body] of (input.tweaks ?? []).entries()) {
    if (!body.trim()) continue;
    await db.insert(edwardTweaks).values({ planId, body: body.trim(), position });
  }
  return { id: planId, status };
}

export async function approvePlan(actor: Actor, id: number) {
  assertCan(actor, "approvePlan");
  const plan = await mustPlan(id);
  if (plan.status === "approved") throw new HttpError(409, "This week is already approved.");
  const pending = await db
    .select({ id: planSuggestions.id })
    .from(planSuggestions)
    .where(and(eq(planSuggestions.planId, id), eq(planSuggestions.status, "pending")));
  if (pending.length) throw new HttpError(409, "Decide the suggested changes before approving the week.");
  if (actor.kind !== "user") throw new HttpError(403, "Only James can approve a week.");
  await db
    .update(mealPlans)
    .set({ status: "approved", approvedBy: actor.id, approvedAt: new Date(), updatedAt: new Date() })
    .where(eq(mealPlans.id, id));
}

export async function reopenPlan(actor: Actor, id: number) {
  assertCan(actor, "reopenPlan");
  await mustPlan(id);
  await db
    .update(mealPlans)
    .set({ status: "draft", approvedBy: null, approvedAt: null, updatedAt: new Date() })
    .where(eq(mealPlans.id, id));
}

export async function suggestChange(actor: Actor, planId: number, body: string, slotId?: number | null) {
  assertCan(actor, "suggestPlan");
  if (actor.kind !== "user") throw new HttpError(403, "You can't do that.");
  const plan = await mustPlan(planId);
  if (plan.status === "approved") {
    throw new HttpError(409, "This week is approved. James can reopen it.");
  }
  const text = body.trim();
  if (!text) throw new HttpError(400, "Write the change you're suggesting.");
  await db.insert(planSuggestions).values({
    planId,
    slotId: slotId ?? null,
    authorId: actor.id,
    body: text,
  });
  if (plan.status === "draft" || plan.status === "proposed") {
    await db.update(mealPlans).set({ status: "changes_suggested", updatedAt: new Date() }).where(eq(mealPlans.id, planId));
  }
}

export async function resolveSuggestion(actor: Actor, id: number, accept: boolean) {
  assertCan(actor, "resolveSuggestion");
  if (actor.kind !== "user") throw new HttpError(403, "Only James can accept or reject a change.");
  const rows = await db.select().from(planSuggestions).where(eq(planSuggestions.id, id)).limit(1);
  const suggestion = rows[0];
  if (!suggestion) throw new HttpError(404, "That suggestion isn't there.");
  if (suggestion.status !== "pending") throw new HttpError(409, "That suggestion is already decided.");
  if (accept && suggestion.slotId) {
    const slots = await db.select().from(mealSlots).where(eq(mealSlots.id, suggestion.slotId)).limit(1);
    if (slots[0]) {
      const notes = [slots[0].notes, `Accepted change: ${suggestion.body}`].filter(Boolean).join("\n");
      await db.update(mealSlots).set({ notes }).where(eq(mealSlots.id, slots[0].id));
    }
  }
  await db
    .update(planSuggestions)
    .set({
      status: accept ? "accepted" : "rejected",
      resolvedBy: actor.id,
      resolvedAt: new Date(),
    })
    .where(eq(planSuggestions.id, id));
}

export async function setTweak(actor: Actor, id: number, decision: "accepted" | "refused" | "pending") {
  assertCan(actor, "decideTweak");
  if (actor.kind !== "user") throw new HttpError(403, "You can't do that.");
  const rows = await db.select().from(edwardTweaks).where(eq(edwardTweaks.id, id)).limit(1);
  if (!rows.length) throw new HttpError(404, "That change isn't there.");
  await db
    .update(edwardTweaks)
    .set({
      decision,
      decidedBy: decision === "pending" ? null : actor.id,
      decidedAt: decision === "pending" ? null : new Date(),
    })
    .where(eq(edwardTweaks.id, id));
}

export async function setGroceryCheck(actor: Actor, planId: number, itemKey: string, checked: boolean) {
  assertCan(actor, "tickGrocery");
  await mustPlan(planId);
  await db
    .insert(groceryChecks)
    .values({ planId, itemKey, checked })
    .onConflictDoUpdate({
      target: [groceryChecks.planId, groceryChecks.itemKey],
      set: { checked },
    });
}

export async function saveAllowlist(actor: Actor, input: { email: string; name: string; role: string }) {
  assertCan(actor, "manageAllowlist");
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, "Enter a real email address.");
  if (!name) throw new HttpError(400, "Add their name.");
  if (!isRole(input.role)) throw new HttpError(400, "Choose owner, adult or child.");
  const existingUser = await db.select().from(user).where(eq(user.email, email)).limit(1);
  if (existingUser[0]?.role === "owner" && input.role !== "owner") await assertKeepsOwner(existingUser[0].id);
  await db
    .insert(allowlist)
    .values({ email, name, role: input.role })
    .onConflictDoUpdate({ target: allowlist.email, set: { name, role: input.role } });
  if (existingUser[0]) {
    await db.update(user).set({ name, role: input.role, updatedAt: new Date() }).where(eq(user.id, existingUser[0].id));
  }
}

export async function removeAllowlist(actor: Actor, email: string) {
  assertCan(actor, "manageAllowlist");
  const normalised = email.trim().toLowerCase();
  const existingUser = await db.select().from(user).where(eq(user.email, normalised)).limit(1);
  if (existingUser[0]?.role === "owner") await assertKeepsOwner(existingUser[0].id);
  await db.delete(allowlist).where(eq(allowlist.email, normalised));
  if (existingUser[0]) {
    await db.delete(session).where(eq(session.userId, existingUser[0].id));
  }
}

export async function listAllowlist() {
  const rows = await db.select().from(allowlist).orderBy(allowlist.name);
  const accounts = await db.select({ id: user.id, email: user.email }).from(user);
  const joined = new Set(accounts.map((account) => account.email));
  return rows.map((row) => ({ ...row, joined: joined.has(row.email) }));
}

export async function listFamily() {
  const rows = await db.select({ id: user.id, name: user.name, role: user.role }).from(user);
  const order = { owner: 0, adult: 1, child: 2 };
  return rows.sort((a, b) => (order[a.role as Role] ?? 9) - (order[b.role as Role] ?? 9) || a.name.localeCompare(b.name, "en-GB"));
}

export async function listNutritionGoals() {
  const rows = await db.select().from(nutritionGoals);
  return rows.map((row) => ({ userId: row.userId, ...goalFromRow(row) }));
}

export async function saveNutritionGoals(actor: Actor, input: {
  userId: string;
  kcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  fibreG: number | null;
  sugarsG: number | null;
  saltG: number | null;
}) {
  assertCan(actor, "manageGoals");
  const people = await db.select().from(user).where(eq(user.id, input.userId)).limit(1);
  const person = people[0];
  if (!person) throw new HttpError(404, "That person isn't in the family.");
  const current = await db.select().from(nutritionGoals).where(eq(nutritionGoals.userId, person.id)).limit(1);
  const recommended = recommendedFor(person.name);
  const base = current[0] ? goalFromRow(current[0]) : recommended;
  const next: NutritionGoal = {
    kcal: cleanGoal(input.kcal),
    kcalBound: base?.kcalBound ?? "target",
    proteinG: cleanGoal(input.proteinG),
    proteinBound: base?.proteinBound ?? "min",
    carbsG: cleanGoal(input.carbsG),
    carbsBound: base?.carbsBound ?? "min",
    fatG: cleanGoal(input.fatG),
    fatBound: base?.fatBound ?? "max",
    fibreG: cleanGoal(input.fibreG),
    fibreBound: base?.fibreBound ?? "min",
    sugarsG: cleanGoal(input.sugarsG),
    sugarsBound: base?.sugarsBound ?? "max",
    sugarsLabel: base?.sugarsLabel ?? "Sugars",
    saltG: cleanGoal(input.saltG),
    saltBound: base?.saltBound ?? "max",
    sourceNote: recommended && sameGoal(nextNumbers(input), recommended)
      ? recommended.sourceNote
      : "Edited by the owner.",
  };
  await db
    .insert(nutritionGoals)
    .values({ userId: person.id, ...next, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: nutritionGoals.userId,
      set: { ...next, updatedAt: new Date() },
    });
}

/** Only the menu needs a display fallback for Chef slots that link to a recipe by ID. */
export async function menuRecipeIndex(ids: number[], role: Role) {
  const rows = await db
    .selectDistinctOn([recipes.id], {
      id: recipes.id, title: recipes.title, mediaId: recipeImages.mediaId, credit: recipeImages.credit,
    })
    .from(recipes)
    .leftJoin(recipeImages, eq(recipeImages.recipeId, recipes.id))
    .where(and(inArray(recipes.id, ids), role === "child" ? ne(recipes.status, "proposed") : undefined))
    .orderBy(recipes.id, recipeImages.position, recipeImages.id);
  return new Map(rows.map(recipe => [recipe.id, recipe]));
}

export async function findHomePlan() {
  const today = londonToday();
  const current = mondayOnOrBefore(today);
  const thisWeek = await db.select().from(mealPlans).where(eq(mealPlans.weekStart, current)).limit(1);
  if (thisWeek[0]) return loadPlan(thisWeek[0].id, today);
  const upcoming = await db
    .select()
    .from(mealPlans)
    .where(gte(mealPlans.weekStart, current))
    .orderBy(asc(mealPlans.weekStart))
    .limit(1);
  if (upcoming[0]) return loadPlan(upcoming[0].id, today);
  const latest = await db.select().from(mealPlans).orderBy(desc(mealPlans.weekStart)).limit(1);
  if (latest[0]) return loadPlan(latest[0].id, today);
  return null;
}

export async function getPlanByWeek(weekStart: string) {
  if (!isMonday(weekStart)) throw new HttpError(400, "The week has to start on a Monday.");
  const rows = await db.select().from(mealPlans).where(eq(mealPlans.weekStart, weekStart)).limit(1);
  if (!rows[0]) return null;
  return loadPlan(rows[0].id, londonToday());
}

export async function getPlanById(id: number) {
  await mustPlan(id);
  return loadPlan(id, londonToday());
}

export async function listPlans() {
  return db
    .select({
      id: mealPlans.id,
      weekStart: mealPlans.weekStart,
      status: mealPlans.status,
      edwardWeek: mealPlans.edwardWeek,
    })
    .from(mealPlans)
    .orderBy(desc(mealPlans.weekStart));
}

export async function listSuggestions(planId?: number) {
  const rows = await db
    .select({
      id: planSuggestions.id,
      planId: planSuggestions.planId,
      slotId: planSuggestions.slotId,
      body: planSuggestions.body,
      status: planSuggestions.status,
      createdAt: planSuggestions.createdAt,
      author: user.name,
      weekStart: mealPlans.weekStart,
    })
    .from(planSuggestions)
    .innerJoin(user, eq(user.id, planSuggestions.authorId))
    .innerJoin(mealPlans, eq(mealPlans.id, planSuggestions.planId))
    .where(planId ? eq(planSuggestions.planId, planId) : undefined)
    .orderBy(desc(planSuggestions.createdAt));
  return rows;
}

export async function listRatings() {
  return db
    .select({
      recipeId: ratings.recipeId,
      recipe: recipes.title,
      slug: recipes.slug,
      userId: ratings.userId,
      name: user.name,
      score: ratings.score,
      origin: ratings.origin,
      updatedAt: ratings.updatedAt,
    })
    .from(ratings)
    .innerJoin(recipes, eq(recipes.id, ratings.recipeId))
    .innerJoin(user, eq(user.id, ratings.userId));
}

export async function queueData(actor: Actor) {
  if (actor.kind === "user" && actor.role === "child") throw new HttpError(403, "You can't do that.");
  const proposed = await db
    .select({ id: recipes.id, title: recipes.title, slug: recipes.slug, description: recipes.description })
    .from(recipes)
    .where(eq(recipes.status, "proposed"))
    .orderBy(desc(recipes.createdAt));
  const suggestions = await listSuggestions();
  const waiting = await db
    .select({
      id: mealPlans.id,
      weekStart: mealPlans.weekStart,
      status: mealPlans.status,
    })
    .from(mealPlans)
    .where(sql`${mealPlans.status} in ('draft', 'proposed', 'changes_suggested')`)
    .orderBy(mealPlans.weekStart);
  return { proposed, suggestions, waiting };
}

async function loadPlan(id: number, today: string) {
  const planRows = await db.select().from(mealPlans).where(eq(mealPlans.id, id)).limit(1);
  const plan = planRows[0];
  const days = await db.select().from(planDays).where(eq(planDays.planId, id)).orderBy(planDays.dayIndex);
  const slots = await db
    .select({
      slot: mealSlots,
      slug: recipes.slug,
      nutrition: recipes.nutrition,
    })
    .from(mealSlots)
    .leftJoin(recipes, eq(recipes.id, mealSlots.recipeId))
    .where(eq(mealSlots.planId, id))
    .orderBy(mealSlots.dayIndex, mealSlots.meal);
  const assigned = await db
    .select({ slotId: mealSlotPeople.slotId, userId: user.id, name: user.name })
    .from(mealSlotPeople)
    .innerJoin(user, eq(user.id, mealSlotPeople.userId))
    .innerJoin(mealSlots, eq(mealSlots.id, mealSlotPeople.slotId))
    .where(eq(mealSlots.planId, id))
    .orderBy(user.name);
  const peopleBySlot = new Map<number, { id: string; name: string }[]>();
  for (const row of assigned) {
    const list = peopleBySlot.get(row.slotId) ?? [];
    list.push({ id: row.userId, name: row.name });
    peopleBySlot.set(row.slotId, list);
  }
  const present = (row: (typeof slots)[number]) => ({
    ...row.slot,
    recipeSlug: row.slug,
    recipeNutrition: row.nutrition,
    people: peopleBySlot.get(row.slot.id) ?? [],
  });
  const suggestions = await listSuggestions(id);
  const tweaks = await db.select().from(edwardTweaks).where(eq(edwardTweaks.planId, id)).orderBy(edwardTweaks.position);
  const recipeIds = [...new Set(slots.map((row) => row.slot.recipeId).filter((value): value is number => value != null))];
  const recipeRows = recipeIds.length
    ? await db
        .select({ id: recipes.id, title: recipes.title, ingredients: recipes.ingredients })
        .from(recipes)
        .where(inArray(recipes.id, recipeIds))
    : [];
  const grocery = buildGrocery(recipeRows);
  const checks = await db.select().from(groceryChecks).where(eq(groceryChecks.planId, id));
  const checked = new Map(checks.map((check) => [check.itemKey, check.checked]));
  const approver = plan.approvedBy
    ? (await db.select({ name: user.name }).from(user).where(eq(user.id, plan.approvedBy)).limit(1))[0]?.name ?? null
    : null;
  return {
    id: plan.id,
    weekStart: plan.weekStart,
    status: plan.status,
    edwardWeek: plan.edwardWeek,
    nutritionNotes: plan.nutritionNotes,
    deckFigures: plan.deckFigures,
    shopNote: plan.shopNote,
    heroMediaId: plan.heroMediaId,
    heroCredit: plan.heroCredit,
    approvedByName: approver,
    relation: weekRelation(plan.weekStart, today),
    days: days.map((day) => ({
      ...day,
      slots: slots.filter((row) => row.slot.dayIndex === day.dayIndex).map(present),
    })),
    looseSlots: slots.filter((row) => !days.some((day) => day.dayIndex === row.slot.dayIndex)).map(present),
    suggestions,
    tweaks,
    grocery: grocery.map((line) => ({ ...line, checked: checked.get(line.key) ?? false })),
    pendingSuggestions: suggestions.filter((item) => item.status === "pending").length,
  };
}

async function writeDays(planId: number, days: DayInput[]) {
  for (const day of days) {
    await db.insert(planDays).values({
      planId,
      dayIndex: day.dayIndex,
      training: day.training ?? null,
      prepNote: day.prepNote ?? null,
      jamesKcal: day.jamesKcal ?? null,
      jamesProteinG: day.jamesProteinG ?? null,
      jamesFatG: day.jamesFatG ?? null,
      jamesCarbsG: day.jamesCarbsG ?? null,
      jamesFibreG: day.jamesFibreG ?? null,
    });
  }
}

async function writeSlots(planId: number, slots: SlotInput[], edwardWeek: boolean) {
  const family = await db.select({ id: user.id, name: user.name, email: user.email }).from(user);
  const shared = new Set<string>();
  const claimed = new Set<string>();
  for (const slot of slots) {
    if (!MEALS.includes(slot.meal)) throw new HttpError(400, "Meals are breakfast, lunch and dinner.");
    if (!Number.isInteger(slot.dayIndex) || slot.dayIndex < 0 || slot.dayIndex > 6) {
      throw new HttpError(400, "Days run from Monday (0) to Sunday (6).");
    }
    const who = matchPeople(family, slot.people);
    const key = `${slot.dayIndex}:${slot.meal}`;
    if (who.audience === "everyone") {
      if (shared.has(key)) throw new HttpError(400, "There's already a shared meal in that slot.");
      shared.add(key);
    } else {
      for (const id of who.userIds) {
        const personKey = `${key}:${id}`;
        if (claimed.has(personKey)) throw new HttpError(400, "A person can only have one plate for each meal.");
        claimed.add(personKey);
      }
    }
    const weekday = slot.dayIndex >= 0 && slot.dayIndex <= 4;
    const inserted = await db
      .insert(mealSlots)
      .values({
        planId,
        dayIndex: slot.dayIndex,
        meal: slot.meal,
        recipeId: slot.recipeId ?? null,
        title: slot.title ?? null,
        notes: slot.notes ?? null,
        kcal: slot.kcal ?? null,
        proteinG: slot.proteinG ?? null,
        minutes: slot.minutes ?? null,
        edwardAtSchool: slot.edwardAtSchool ?? (who.audience === "everyone" && edwardWeek && weekday && slot.meal === "lunch"),
        carlaPreppedNightBefore: slot.carlaPreppedNightBefore ?? false,
        mediaId: slot.mediaId ?? null,
        photoCredit: slot.photoCredit ?? null,
        audience: who.audience,
      })
      .returning({ id: mealSlots.id });
    if (who.userIds.length) {
      await db.insert(mealSlotPeople).values(who.userIds.map((userId) => ({ slotId: inserted[0].id, userId })));
    }
  }
}

async function attachImages(recipeId: number, images: { mediaId: number; alt?: string; credit?: string }[]) {
  for (const [position, image] of images.entries()) {
    await db.insert(recipeImages).values({
      recipeId,
      mediaId: image.mediaId,
      alt: image.alt ?? null,
      credit: image.credit ?? null,
      position,
    });
  }
}

async function mustRecipe(id: number) {
  const rows = await db.select().from(recipes).where(eq(recipes.id, id)).limit(1);
  if (!rows[0]) throw new HttpError(404, "That recipe isn't there.");
  return rows[0];
}

async function mustPlan(id: number) {
  const rows = await db.select().from(mealPlans).where(eq(mealPlans.id, id)).limit(1);
  if (!rows[0]) throw new HttpError(404, "That plan isn't there.");
  return rows[0];
}

async function assertKeepsOwner(userId: string) {
  const owners = await db.select({ id: user.id }).from(user).where(eq(user.role, "owner"));
  if (owners.length <= 1 && owners[0]?.id === userId) {
    throw new HttpError(409, "James has to keep at least one owner.");
  }
}

function empty(value: string | null | undefined) {
  const text = value?.trim();
  return text ? text : null;
}

function goalFromRow(row: typeof nutritionGoals.$inferSelect): NutritionGoal {
  return {
    kcal: row.kcal,
    kcalBound: asBound(row.kcalBound),
    proteinG: row.proteinG,
    proteinBound: asBound(row.proteinBound),
    carbsG: row.carbsG,
    carbsBound: asBound(row.carbsBound),
    fatG: row.fatG,
    fatBound: asBound(row.fatBound),
    fibreG: row.fibreG,
    fibreBound: asBound(row.fibreBound),
    sugarsG: row.sugarsG,
    sugarsBound: asBound(row.sugarsBound),
    sugarsLabel: row.sugarsLabel,
    saltG: row.saltG,
    saltBound: asBound(row.saltBound),
    sourceNote: row.sourceNote,
  };
}

function nextNumbers(input: {
  kcal: number | null;
  proteinG: number | null;
  carbsG: number | null;
  fatG: number | null;
  fibreG: number | null;
  sugarsG: number | null;
  saltG: number | null;
}): NutritionGoal {
  return {
    kcal: cleanGoal(input.kcal),
    proteinG: cleanGoal(input.proteinG),
    carbsG: cleanGoal(input.carbsG),
    fatG: cleanGoal(input.fatG),
    fibreG: cleanGoal(input.fibreG),
    sugarsG: cleanGoal(input.sugarsG),
    saltG: cleanGoal(input.saltG),
    kcalBound: "target",
    proteinBound: "min",
    carbsBound: "min",
    fatBound: "max",
    fibreBound: "min",
    sugarsBound: "max",
    sugarsLabel: "Sugars",
    saltBound: "max",
    sourceNote: "",
  };
}

function cleanGoal(value: number | null): number | null {
  if (value == null) return null;
  if (!Number.isFinite(value) || value < 0 || value > 20000) {
    throw new HttpError(400, "Enter a nutrition goal as a number from 0 to 20,000.");
  }
  return Math.round(value * 10) / 10;
}

function intOrNull(value: number | null | undefined) {
  if (value == null || Number.isNaN(value)) return null;
  return Math.round(value);
}

function normaliseNutrition(value: Partial<Nutrition> | null | undefined): Nutrition | null {
  if (!value) return null;
  const next = blankNutrition();
  let any = false;
  (Object.keys(next) as (keyof Nutrition)[]).forEach((key) => {
    if (key === "note") return;
    const raw = value[key];
    if (typeof raw === "number" && Number.isFinite(raw)) {
      next[key] = raw;
      any = true;
    }
  });
  if (value.note) next.note = String(value.note).slice(0, 500);
  return any || next.note ? next : null;
}

type SlotInput = {
  dayIndex: number;
  meal: Meal;
  recipeId?: number | null;
  title?: string | null;
  notes?: string | null;
  kcal?: number | null;
  proteinG?: number | null;
  minutes?: number | null;
  edwardAtSchool?: boolean;
  carlaPreppedNightBefore?: boolean;
  mediaId?: number | null;
  photoCredit?: string | null;
  /** Names, emails or user ids. Omit for a meal the whole household shares. */
  people?: string[] | null;
};

type DayInput = {
  dayIndex: number;
  training?: string | null;
  prepNote?: string | null;
  jamesKcal?: number | null;
  jamesProteinG?: number | null;
  jamesFatG?: number | null;
  jamesCarbsG?: number | null;
  jamesFibreG?: number | null;
};

export type { SlotInput, DayInput };

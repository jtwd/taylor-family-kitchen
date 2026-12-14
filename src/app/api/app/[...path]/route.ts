import { NextResponse } from "next/server";
import { fail, num, readJson } from "@/lib/http";
import { importRecipeFromUrl } from "@/lib/import-url";
import { readRecipePhoto } from "@/lib/import-photo";
import { HttpError } from "@/lib/access";
import type { Ingredient, Nutrition, RecipeStatus, SourceKind } from "@/lib/types";
import {
  approvePlan,
  createPlan,
  createRecipe,
  decideRecipe,
  deleteRecipe,
  estimateAndStore,
  getRecipe,
  listRecipes,
  reopenPlan,
  removeAllowlist,
  requireActor,
  resolveSuggestion,
  saveAllowlist,
  saveMedia,
  saveNutritionGoals,
  setGroceryCheck,
  setRating,
  setTweak,
  suggestChange,
  updateRecipe,
  type RecipeInput,
} from "@/lib/service";

type Ctx = { params: Promise<{ path: string[] }> };

async function go(request: Request, context: Ctx, method: string) {
  const actor = await requireActor();
  const path = (await context.params).path;
  const url = new URL(request.url);

  if (method === "GET" && path[0] === "recipes" && path.length === 1) {
    return NextResponse.json(
      await listRecipes(actor, {
        q: url.searchParams.get("q") ?? undefined,
        tag: url.searchParams.get("tag") ?? undefined,
        status: url.searchParams.get("status") ?? undefined,
        personId: url.searchParams.get("person") ?? undefined,
        score: url.searchParams.get("score") ?? undefined,
      }),
    );
  }
  if (method === "GET" && path[0] === "recipes" && path[1]) {
    return NextResponse.json(await getRecipe(actor, requiredId(path[1])));
  }
  if (method === "POST" && path[0] === "recipes" && path.length === 1) {
    const body = await readJson(request);
    return NextResponse.json(await createRecipe(actor, recipeInput(body)), { status: 201 });
  }
  if (method === "PATCH" && path[0] === "recipes" && path[1] && path.length === 2) {
    const body = await readJson(request);
    return NextResponse.json(await updateRecipe(actor, requiredId(path[1]), recipeInput(body)));
  }
  if (method === "DELETE" && path[0] === "recipes" && path[1] && path.length === 2) {
    await deleteRecipe(actor, requiredId(path[1]));
    return NextResponse.json({ ok: true });
  }
  if (method === "POST" && path[0] === "recipes" && path[2] === "decision") {
    const body = await readJson(request);
    return NextResponse.json(
      await decideRecipe(actor, requiredId(path[1]), Boolean(body.approve), body.status as RecipeStatus | undefined),
    );
  }
  if (method === "POST" && path[0] === "recipes" && path[2] === "estimate") {
    return NextResponse.json(await estimateAndStore(actor, requiredId(path[1])));
  }
  if (method === "POST" && path[0] === "ratings") {
    const body = await readJson(request);
    const recipeId = num(body.recipeId);
    if (recipeId == null) throw new HttpError(400, "Which recipe?");
    await setRating(actor, recipeId, body.score == null ? null : num(body.score));
    return NextResponse.json({ ok: true });
  }
  if (method === "POST" && path[0] === "plans" && path.length === 1) {
    const body = await readJson(request);
    const weekStart = String(body.weekStart ?? "");
    return NextResponse.json(
      await createPlan(actor, { weekStart, status: body.status === "proposed" ? "proposed" : "draft" }),
      { status: 201 },
    );
  }
  if (method === "POST" && path[0] === "plans" && path[2] === "approve") {
    await approvePlan(actor, requiredId(path[1]));
    return NextResponse.json({ ok: true });
  }
  if (method === "POST" && path[0] === "plans" && path[2] === "reopen") {
    await reopenPlan(actor, requiredId(path[1]));
    return NextResponse.json({ ok: true });
  }
  if (method === "POST" && path[0] === "plans" && path[2] === "suggestions") {
    const body = await readJson(request);
    await suggestChange(actor, requiredId(path[1]), String(body.body ?? ""), num(body.slotId));
    return NextResponse.json({ ok: true }, { status: 201 });
  }
  if (method === "POST" && path[0] === "suggestions" && path[1]) {
    const body = await readJson(request);
    await resolveSuggestion(actor, requiredId(path[1]), Boolean(body.accept));
    return NextResponse.json({ ok: true });
  }
  if (method === "POST" && path[0] === "tweaks" && path[1]) {
    const body = await readJson(request);
    const decision = body.decision;
    if (decision !== "accepted" && decision !== "refused" && decision !== "pending") {
      throw new HttpError(400, "Accept it, refuse it, or leave it undecided.");
    }
    await setTweak(actor, requiredId(path[1]), decision);
    return NextResponse.json({ ok: true });
  }
  if (method === "POST" && path[0] === "grocery") {
    const body = await readJson(request);
    const planId = num(body.planId);
    if (planId == null || typeof body.itemKey !== "string") throw new HttpError(400, "Which item?");
    await setGroceryCheck(actor, planId, body.itemKey, Boolean(body.checked));
    return NextResponse.json({ ok: true });
  }
  if (method === "POST" && path[0] === "goals" && path.length === 1) {
    const body = await readJson(request);
    await saveNutritionGoals(actor, {
      userId: String(body.userId ?? ""),
      kcal: num(body.kcal),
      proteinG: num(body.proteinG),
      carbsG: num(body.carbsG),
      fatG: num(body.fatG),
      fibreG: num(body.fibreG),
      sugarsG: num(body.sugarsG),
      saltG: num(body.saltG),
    });
    return NextResponse.json({ ok: true });
  }
  if (method === "POST" && path[0] === "allowlist") {
    const body = await readJson(request);
    await saveAllowlist(actor, {
      email: String(body.email ?? ""),
      name: String(body.name ?? ""),
      role: String(body.role ?? ""),
    });
    return NextResponse.json({ ok: true });
  }
  if (method === "DELETE" && path[0] === "allowlist") {
    await removeAllowlist(actor, url.searchParams.get("email") ?? "");
    return NextResponse.json({ ok: true });
  }
  if (method === "POST" && path[0] === "import" && path[1] === "url") {
    const body = await readJson(request);
    const recipe = await importRecipeFromUrl(String(body.url ?? ""));
    let mediaId: number | null = null;
    if (recipe.imageUrl) {
      try {
        const { fetchPublic } = await import("@/lib/fetch-url");
        const image = await fetchPublic(recipe.imageUrl, "image/jpeg,image/png,image/webp,image/gif");
        mediaId = await saveMedia(image.body, image.contentType || "image/jpeg");
      } catch {
        mediaId = null;
      }
    }
    return NextResponse.json({ recipe, mediaId });
  }
  if (method === "POST" && path[0] === "import" && path[1] === "photo") {
    const form = await request.formData();
    const file = form.get("photo");
    if (!(file instanceof File)) throw new HttpError(400, "Choose a photo.");
    const bytes = Buffer.from(await file.arrayBuffer());
    const mediaId = await saveMedia(bytes, file.type || "image/jpeg");
    const read = await readRecipePhoto(bytes, file.type || "image/jpeg");
    return NextResponse.json({ mediaId, read });
  }
  throw new HttpError(404, "Not found.");
}

function requiredId(value: string) {
  const id = num(value);
  if (id == null) throw new HttpError(400, "That id isn't a number.");
  return id;
}

function recipeInput(body: Record<string, unknown>): RecipeInput {
  return {
    title: String(body.title ?? ""),
    description: stringOrNull(body.description),
    sourceKind: (body.sourceKind as SourceKind | null) ?? null,
    sourceLabel: stringOrNull(body.sourceLabel),
    sourceUrl: stringOrNull(body.sourceUrl),
    servings: num(body.servings),
    servingsLabel: stringOrNull(body.servingsLabel),
    prepMinutes: num(body.prepMinutes),
    cookMinutes: num(body.cookMinutes),
    ingredients: Array.isArray(body.ingredients) ? (body.ingredients as Ingredient[]) : [],
    steps: Array.isArray(body.steps) ? body.steps.map(String) : [],
    tags: Array.isArray(body.tags) ? body.tags.map(String) : [],
    edwardPlain: stringOrNull(body.edwardPlain),
    notes: stringOrNull(body.notes),
    nutrition: (body.nutrition as Partial<Nutrition> | null) ?? null,
    nutritionSource: stringOrNull(body.nutritionSource),
    status: body.status as RecipeStatus | undefined,
    images: Array.isArray(body.images)
      ? body.images.flatMap((image) => {
          const record = image as { mediaId?: unknown; credit?: unknown; alt?: unknown };
          const mediaId = num(record.mediaId);
          return mediaId == null ? [] : [{ mediaId, credit: stringOrNull(record.credit) ?? undefined, alt: stringOrNull(record.alt) ?? undefined }];
        })
      : undefined,
  };
}

function stringOrNull(value: unknown) {
  return typeof value === "string" ? value : null;
}

export async function GET(request: Request, context: Ctx) {
  try {
    return await go(request, context, "GET");
  } catch (error) {
    return fail(error);
  }
}
export async function POST(request: Request, context: Ctx) {
  try {
    return await go(request, context, "POST");
  } catch (error) {
    return fail(error);
  }
}
export async function PATCH(request: Request, context: Ctx) {
  try {
    return await go(request, context, "PATCH");
  } catch (error) {
    return fail(error);
  }
}
export async function DELETE(request: Request, context: Ctx) {
  try {
    return await go(request, context, "DELETE");
  } catch (error) {
    return fail(error);
  }
}

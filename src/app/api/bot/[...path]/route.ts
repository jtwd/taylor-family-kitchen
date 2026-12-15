import { NextResponse } from "next/server";
import { assertChef } from "@/lib/bot-auth";
import { HttpError } from "@/lib/access";
import { fail, num, readJson } from "@/lib/http";
import type { Ingredient, Meal, Nutrition, RecipeStatus, SourceKind } from "@/lib/types";
import { MEALS } from "@/lib/types";
import {
  addImage,
  addImageFromUrl,
  createPlan,
  createRecipe,
  getPlanById,
  getPlanByWeek,
  listPlans,
  listRatings,
  listRecipes,
  listSuggestions,
  readMedia,
  saveMedia,
  updateRecipe,
  type DayInput,
  type RecipeInput,
  type SlotInput,
} from "@/lib/service";

const chef = { kind: "chef" } as const;
type Ctx = { params: Promise<{ path: string[] }> };

async function go(request: Request, context: Ctx, method: string) {
  assertChef(request);
  const path = (await context.params).path;
  const url = new URL(request.url);

  if (method === "GET" && path[0] === "recipes" && !path[1]) {
    return NextResponse.json(await listRecipes(chef, { q: url.searchParams.get("q") ?? undefined }));
  }
  if (method === "POST" && path[0] === "recipes" && !path[1]) {
    const body = await readJson(request);
    const created = await createRecipe(chef, recipeInput(body));
    for (const imageUrl of asStrings(body.imageUrls)) {
      await addImageFromUrl(chef, created.id, imageUrl);
    }
    return NextResponse.json(created, { status: 201 });
  }
  if (method === "PATCH" && path[0] === "recipes" && path[1] && !path[2]) {
    const body = await readJson(request);
    return NextResponse.json(await updateRecipe(chef, requiredId(path[1]), recipeInput(body)));
  }
  if (method === "POST" && path[0] === "recipes" && path[2] === "images") {
    const contentType = request.headers.get("content-type") ?? "";
    if (contentType.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file");
      if (!(file instanceof File)) throw new HttpError(400, "Attach a file.");
      const mediaId = await saveMedia(Buffer.from(await file.arrayBuffer()), file.type || "image/jpeg");
      await addImage(chef, requiredId(path[1]), mediaId, String(form.get("credit") ?? "") || undefined);
      return NextResponse.json({ id: mediaId, url: `/api/media/${mediaId}` }, { status: 201 });
    }
    const body = await readJson(request);
    const imageUrl = String(body.url ?? "");
    if (!imageUrl) throw new HttpError(400, "Send an image url, or upload a file.");
    const mediaId = await addImageFromUrl(chef, requiredId(path[1]), imageUrl);
    return NextResponse.json({ id: mediaId, url: `/api/media/${mediaId}` }, { status: 201 });
  }
  if (method === "GET" && path[0] === "media" && path[1]) {
    const file = await readMedia(requiredId(path[1]));
    if (!file) throw new HttpError(404, "That photo isn't there.");
    return new NextResponse(new Uint8Array(file.bytes), {
      headers: { "content-type": file.mime },
    });
  }
  if (method === "GET" && path[0] === "plans" && !path[1]) {
    const week = url.searchParams.get("week");
    if (week) {
      const plan = await getPlanByWeek(week);
      if (!plan) throw new HttpError(404, "No plan for that week.");
      return NextResponse.json(plan);
    }
    return NextResponse.json(await listPlans());
  }
  if (method === "GET" && path[0] === "plans" && path[1]) {
    return NextResponse.json(await getPlanById(requiredId(path[1])));
  }
  if (method === "POST" && path[0] === "plans" && !path[1]) {
    const body = await readJson(request);
    const status = body.status === "draft" ? "draft" : "proposed";
    if (body.status && body.status !== "draft" && body.status !== "proposed") {
      throw new HttpError(403, "Chef can propose a plan. James approves it.");
    }
    const created = await createPlan(chef, {
      weekStart: String(body.weekStart ?? ""),
      status,
      nutritionNotes: stringOrNull(body.nutritionNotes),
      deckFigures: stringOrNull(body.deckFigures),
      shopNote: stringOrNull(body.shopNote),
      edwardWeek: typeof body.edwardWeek === "boolean" ? body.edwardWeek : undefined,
      tweaks: asStrings(body.edwardTweaks),
      slots: readSlots(body.slots),
      days: readDays(body.days),
    });
    return NextResponse.json(created, { status: 201 });
  }
  if (method === "GET" && path[0] === "ratings") {
    return NextResponse.json(await listRatings());
  }
  if (method === "GET" && path[0] === "suggestions") {
    const planId = num(url.searchParams.get("planId"));
    return NextResponse.json(await listSuggestions(planId ?? undefined));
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
  };
}

function readSlots(value: unknown): SlotInput[] {
  if (!Array.isArray(value)) return [];
  return value.map((slot) => {
    const record = slot as Record<string, unknown>;
    const meal = String(record.meal ?? "");
    if (!MEALS.includes(meal as Meal)) throw new HttpError(400, "Meals are breakfast, lunch and dinner.");
    return {
      dayIndex: num(record.dayIndex) ?? 0,
      meal: meal as Meal,
      recipeId: num(record.recipeId),
      title: stringOrNull(record.title),
      notes: stringOrNull(record.notes),
      kcal: num(record.kcal),
      proteinG: num(record.proteinG),
      minutes: num(record.minutes),
      edwardAtSchool: typeof record.edwardAtSchool === "boolean" ? record.edwardAtSchool : undefined,
      carlaPreppedNightBefore:
        typeof record.carlaPreppedNightBefore === "boolean" ? record.carlaPreppedNightBefore : undefined,
      people: readPeople(record.for ?? record.people),
    };
  });
}

function readPeople(value: unknown): string[] | null {
  if (value == null) return null;
  if (typeof value === "string") {
    const text = value.trim();
    if (!text || /^(everyone|all|household)$/i.test(text)) return null;
    return [text];
  }
  if (!Array.isArray(value)) throw new HttpError(400, "Name who a meal is for, or leave it for everyone.");
  const names = value.map((item) => {
    if (typeof item !== "string" && typeof item !== "number") {
      throw new HttpError(400, "Name who a meal is for, or leave it for everyone.");
    }
    return String(item).trim();
  }).filter(Boolean);
  return names.length ? names : null;
}

function readDays(value: unknown): DayInput[] {
  if (!Array.isArray(value)) return [];
  return value.map((day) => {
    const record = day as Record<string, unknown>;
    return {
      dayIndex: num(record.dayIndex) ?? 0,
      training: stringOrNull(record.training),
      prepNote: stringOrNull(record.prepNote),
      jamesKcal: num(record.jamesKcal),
      jamesProteinG: num(record.jamesProteinG),
      jamesFatG: num(record.jamesFatG),
      jamesCarbsG: num(record.jamesCarbsG),
      jamesFibreG: num(record.jamesFibreG),
    };
  });
}

function asStrings(value: unknown) {
  return Array.isArray(value) ? value.map(String).filter(Boolean) : [];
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

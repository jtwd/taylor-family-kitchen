import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { db, pg } from "../src/db";
import {
  allowlist,
  mealPlans,
  mealSlotPeople,
  mealSlots,
  media,
  nutritionGoals,
  planDays,
  recipeImages,
  recipes,
  ratings,
  edwardTweaks,
  user,
} from "../src/db/schema";
import { recommendedFor } from "../src/lib/goals";
import { blankNutrition } from "../src/lib/types";
import { parseLibraryExport } from "../src/lib/parse-library";
import { WEEK } from "./week-data";

async function main() {
const people = [
  { id: "user_james", env: "JAMES_EMAIL", nameEnv: "JAMES_NAME", fallbackName: "James", role: "owner" },
  { id: "user_carla", env: "CARLA_EMAIL", nameEnv: "CARLA_NAME", fallbackName: "Carla", role: "adult" },
  { id: "user_edward", env: "EDWARD_EMAIL", nameEnv: "EDWARD_NAME", fallbackName: "Edward", role: "child" },
] as const;

function emailFor(key: (typeof people)[number]["env"]) {
  const value = process.env[key]?.trim().toLowerCase();
  if (!value) throw new Error(`Set ${key} before seeding.`);
  return value;
}

const document = JSON.parse(readFileSync("data/recipe-library-export.json", "utf8"));
const parsed = parseLibraryExport(document);
if (parsed.length !== 14) throw new Error(`Expected 14 recipes, parsed ${parsed.length}.`);
const rated = parsed.filter((recipe) => recipe.ratings.length);
if (rated.length !== 1 || rated[0].slug !== "nigellas-orzo-with-pancetta-and-peas") {
  throw new Error("Only Nigella's orzo should carry ratings from the library.");
}
const orzo = rated[0];
const scores = Object.fromEntries(orzo.ratings.map((rating) => [rating.name, rating.score]));
if (scores.James !== 2 || scores.Carla !== 2 || scores.Edward !== 0) {
  throw new Error(`Orzo ratings were not imported faithfully: ${JSON.stringify(scores)}`);
}
const unscored = parsed.filter((recipe) => recipe.unscoredNote).map((recipe) => recipe.slug).sort();
const expectedUnscored = [
  "chicken-fajitas",
  "hunters-chicken",
  "pepperoni-pizza-night-no-yeast-pizza",
  "sunday-roast-chicken",
].sort();
if (unscored.join() !== expectedUnscored.join()) {
  throw new Error(`Unscored 'Edward likes it' notes: ${unscored.join(", ")}`);
}

const nameToId: Record<string, string> = { James: "user_james", Carla: "user_carla", Edward: "user_edward" };

for (const person of people) {
  const email = emailFor(person.env);
  const name = process.env[person.nameEnv]?.trim() || person.fallbackName;
  const existing = await db.select().from(user).where(eq(user.id, person.id));
  if (existing[0] && existing[0].email !== email) {
    await db.delete(allowlist).where(eq(allowlist.email, existing[0].email));
  }
  if (existing.length) {
    await db.update(user).set({ email, name, role: person.role, emailVerified: true, updatedAt: new Date() }).where(eq(user.id, person.id));
  } else {
    await db.insert(user).values({
      id: person.id,
      email,
      name,
      role: person.role,
      emailVerified: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
  }
  await db
    .insert(allowlist)
    .values({ email, name, role: person.role })
    .onConflictDoUpdate({ target: allowlist.email, set: { name, role: person.role } });
  const goal = recommendedFor(name);
  if (goal) {
    await db.insert(nutritionGoals).values({ userId: person.id, ...goal }).onConflictDoNothing();
  }
}

const slugToId = new Map<string, number>();
for (const recipe of parsed) {
  const nutrition = {
    ...blankNutrition(),
    kcal: recipe.kcal,
    protein_g: recipe.protein,
  };
  const values = {
    title: recipe.title,
    slug: recipe.slug,
    description: null,
    sourceKind: recipe.sourceKind,
    sourceLabel: recipe.sourceLabel,
    sourceUrl: recipe.sourceUrl,
    servings: recipe.servings,
    servingsLabel: recipe.servingsLabel,
    prepMinutes: recipe.prepMinutes,
    cookMinutes: recipe.cookMinutes,
    ingredients: recipe.ingredients,
    steps: recipe.steps,
    tags: recipe.tags,
    edwardPlain: recipe.edwardPlain,
    unscoredNote: recipe.unscoredNote,
    notes: recipe.notes,
    nutrition,
    nutritionSource: "library",
    nutritionLabel: recipe.nutritionLabel,
    status: recipe.status,
    fromLibrary: true,
    updatedAt: new Date(),
  };
  const existing = await db.select({ id: recipes.id }).from(recipes).where(eq(recipes.slug, recipe.slug));
  let id = existing[0]?.id;
  if (id) {
    await db.update(recipes).set(values).where(eq(recipes.id, id));
  } else {
    const inserted = await db.insert(recipes).values(values).returning({ id: recipes.id });
    id = inserted[0].id;
  }
  slugToId.set(recipe.slug, id);
  for (const rating of recipe.ratings) {
    const userId = nameToId[rating.name];
    const found = await db
      .select({ userId: ratings.userId })
      .from(ratings)
      .where(eq(ratings.recipeId, id));
    if (!found.some((row) => row.userId === userId)) {
      await db.insert(ratings).values({
        recipeId: id,
        userId,
        score: rating.score,
        origin: "library",
      });
    }
  }
}

async function ensurePhoto(file: string) {
  const bytes = readFileSync(`data/photos/${file}`);
  const inserted = await db.insert(media).values({ mime: "image/jpeg", bytes }).returning({ id: media.id });
  return inserted[0].id;
}

const photoBySlug: Record<string, { file: string; credit: string }> = {
  "sunday-roast-chicken": {
    file: "mon-roast-chicken.jpg",
    credit: "Photo: BBC Food, slow-cooked roast chicken (not James's own).",
  },
  "thai-red-curry-with-roast-leftovers": {
    file: "tue-thai-curry.jpg",
    credit: "Photo: BBC Good Food, Thai red chicken curry (not James's own).",
  },
  "pepperoni-pizza-night-no-yeast-pizza": {
    file: "wed-pepperoni-pizza.jpg",
    credit: "Photo: BBC Food, quick pepperoni pizza (not James's own).",
  },
  "chicken-fajitas": {
    file: "thu-chicken-fajitas.jpg",
    credit: "Photo: BBC Food, easy chicken fajitas (not James's own).",
  },
  "crispy-fish-chips-and-mushy-peas": {
    file: "fri-fish-and-chips.jpg",
    credit: "Photo: BBC Good Food, crispy fish and chips (not James's own).",
  },
  "corned-beef-hash": {
    file: "sat-corned-beef-hash.jpg",
    credit: "Photo: BBC Good Food, corned beef hash (not James's own).",
  },
};

const mediaForFile = new Map<string, number>();
for (const [slug, photo] of Object.entries(photoBySlug)) {
  const recipeId = slugToId.get(slug);
  if (!recipeId) throw new Error(`No recipe for photo ${slug}`);
  const existing = await db.select().from(recipeImages).where(eq(recipeImages.recipeId, recipeId));
  if (existing.length) {
    mediaForFile.set(photo.file, existing[0].mediaId);
    continue;
  }
  const mediaId = await ensurePhoto(photo.file);
  mediaForFile.set(photo.file, mediaId);
  await db.insert(recipeImages).values({ recipeId, mediaId, credit: photo.credit, alt: slug, position: 0 });
}

const existingPlan = await db.select().from(mealPlans).where(eq(mealPlans.weekStart, WEEK.weekStart));
if (!existingPlan.length) {
  const heroId = await ensurePhoto(WEEK.hero);
  const inserted = await db
    .insert(mealPlans)
    .values({
      weekStart: WEEK.weekStart,
      status: "approved",
      edwardWeek: true,
      nutritionNotes: WEEK.nutritionNotes,
      deckFigures: WEEK.deckFigures,
      shopNote: WEEK.shopNote,
      heroMediaId: heroId,
      heroCredit: WEEK.heroCredit,
      createdBy: "import",
      approvedBy: "user_james",
      approvedAt: new Date("2026-12-13T18:00:00Z"),
    })
    .returning({ id: mealPlans.id });
  const planId = inserted[0].id;
  for (const day of WEEK.days) {
    await db.insert(planDays).values({
      planId,
      dayIndex: day.dayIndex,
      training: day.training,
      prepNote: day.prepNote,
      jamesKcal: day.jamesKcal,
      jamesProteinG: day.jamesProteinG,
      jamesFatG: day.jamesFatG,
      jamesCarbsG: day.jamesCarbsG,
      jamesFibreG: day.jamesFibreG,
    });
    for (const slot of day.slots) {
      let mediaId: number | null = null;
      if ("photo" in slot && slot.photo) {
        mediaId = mediaForFile.get(slot.photo) ?? (await ensurePhoto(slot.photo));
        mediaForFile.set(slot.photo, mediaId);
      }
      await db.insert(mealSlots).values({
        planId,
        dayIndex: day.dayIndex,
        meal: slot.meal,
        recipeId: "recipeSlug" in slot && slot.recipeSlug ? slugToId.get(slot.recipeSlug) ?? null : null,
        title: slot.title,
        notes: "notes" in slot ? slot.notes ?? null : null,
        kcal: slot.kcal,
        proteinG: slot.proteinG,
        minutes: "minutes" in slot ? slot.minutes ?? null : null,
        edwardAtSchool: "edwardAtSchool" in slot ? Boolean(slot.edwardAtSchool) : false,
        carlaPreppedNightBefore: "carlaPreppedNightBefore" in slot ? Boolean(slot.carlaPreppedNightBefore) : false,
        mediaId,
        photoCredit: "photoCredit" in slot ? slot.photoCredit ?? null : null,
      });
    }
  }
  for (const [position, body] of WEEK.tweaks.entries()) {
    await db.insert(edwardTweaks).values({ planId, body, position, decision: "pending" });
  }
  // The shared Monday roast stays for the household. This plate is the deck note
  // “Edward: no gravy, a few carrots.” It is not one of the original 18 entries.
  const [plate] = await db.insert(mealSlots).values({
    planId,
    dayIndex: 0,
    meal: "dinner",
    audience: "selected",
    title: "Roast chicken, roast potatoes, carrots and peas, no gravy",
    notes: "Edward's plate, from the note on the shared roast.",
  }).returning({ id: mealSlots.id });
  await db.insert(mealSlotPeople).values({ slotId: plate.id, userId: "user_edward" });
  console.log(`Seeded approved plan w/c ${WEEK.weekStart}.`);
} else {
  console.log("Week plan already present; left it as it is.");
}

console.log(`Imported ${parsed.length} recipes. Ratings written only where the library had a score.`);
await pg.end();
}

main().catch(async (error) => {
  console.error(error);
  await pg.end().catch(() => undefined);
  process.exit(1);
});

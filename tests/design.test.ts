import assert from "node:assert/strict";
import { test } from "node:test";
import { can } from "../src/lib/access";
import { buildGrocery } from "../src/lib/grocery";
import { parseRecipeHtml } from "../src/lib/import-url";
import { cookingTime, libraryUrl, matchesRating, normaliseQuery } from "../src/lib/library";
import { menuDays, weekRange, type Plan, type Slot } from "../src/lib/menu";
import { readRecipeForm } from "../src/lib/recipe-form";
import { londonToday, mondayOnOrBefore } from "../src/lib/weeks";

test("a week has seven dates even if Chef only sent a loose slot", () => {
  const days = menuDays({
    weekStart: "2026-12-28",
    days: [{ dayIndex: 1, prepNote: "Make ahead", slots: [] as Slot[] } as Plan["days"][number]],
    looseSlots: [{ dayIndex: 6, meal: "dinner", title: "Soup" } as Slot],
  });
  assert.equal(days.length, 7);
  assert.equal(days[6].date, "2027-01-03");
  assert.equal(days[6].slots[0].title, "Soup");
  assert.equal(days[1].notes?.prepNote, "Make ahead");
  assert.equal(weekRange(days[0].date), "28 December 2026 – 3 January 2027");
  assert.equal(weekRange("2026-11-30"), "30 November–6 December 2026");
  assert.equal(weekRange("2026-12-14"), "14–20 December 2026");
});

test("today and the current week follow London during BST", () => {
  const today = londonToday(new Date("2026-06-07T23:30:00Z"));
  assert.equal(today, "2026-06-08");
  assert.equal(mondayOnOrBefore(today), today);
  assert.equal(mondayOnOrBefore("2026-06-07"), "2026-06-01");
});

test("a dislike (0) is distinct from missing or somebody else’s rating", () => {
  const recipe = { ratings: [{ userId: "a", score: 0 }, { userId: "b", score: 2 }] };
  assert.ok(matchesRating(recipe, "a", "0"));
  assert.ok(matchesRating(recipe, "", "2"));
  assert.ok(matchesRating(recipe, "c", "unrated"));
  assert.ok(!matchesRating(recipe, "", "unrated"));
  assert.ok(!matchesRating(recipe, "a", "unrated"));
  assert.ok(!matchesRating(recipe, "b", "0"));
  assert.ok(matchesRating(recipe, "c", ""));
});

test("library links preserve list view, multiword tags and literal ampersands", () => {
  const params = normaliseQuery({ tag: " Fish & chips ", score: "0", status: "typo", layout: "list" });
  assert.equal(libraryUrl(params), "/recipes?tag=Fish+%26+chips&score=0&layout=list");
  assert.equal(libraryUrl({}), "/recipes");
  assert.equal(normaliseQuery({ score: "9" }).score, "");
  assert.equal(cookingTime(0, 0), "0 min");
  assert.equal(cookingTime(20, 80), "1 hr 40 min");
  assert.equal(cookingTime(null, 45), null);
});

test("saving preserves zero minutes, units, fractions, attribution and decimal nutrition", () => {
  const fields = new FormData();
  for (const [key, value] of Object.entries({
    title: "  Basil pesto  ", status: "trying", prepMinutes: "5", cookMinutes: "0",
    servings: "3", servingsLabel: "3, with leftovers", tags: "Italian, Vegan, Italian",
    row: "7", "item-7": "basil", "quantity-7": "1/2", "unit-7": "bunch",
    "credit-0": "Photo by Sam", "alt-0": "Pesto in a jar", salt_g: "0.35", kcal: "0",
    steps: "Wash basil\n\n Blend", nutritionNote: "Per spoon",
  })) fields.set(key, value);
  const result = readRecipeForm(fields, { images: [{ mediaId: 9 }], nutritionSource: "jsonld" });
  assert.deepEqual(result.errors, {});
  assert.equal(result.recipe.title, "Basil pesto");
  assert.equal(result.recipe.cookMinutes, 0);
  assert.equal(result.recipe.servingsLabel, "3, with leftovers");
  assert.deepEqual(result.recipe.tags, ["Italian", "Vegan"]);
  assert.deepEqual(result.recipe.ingredients, [{ quantity: "1/2", unit: "bunch", item: "basil" }]);
  assert.deepEqual(result.recipe.images, [{ mediaId: 9, alt: "Pesto in a jar", credit: "Photo by Sam" }]);
  assert.equal(result.recipe.nutrition?.salt_g, 0.35);
  assert.equal(result.recipe.nutrition?.kcal, 0);
  assert.equal(result.recipe.nutrition?.protein_g, null);
  assert.equal(result.recipe.nutritionSource, "jsonld");
  assert.equal(result.recipe.nutrition?.note, "Per spoon");
  assert.deepEqual(result.recipe.steps, ["Wash basil", "Blend"]);
});

test("validation identifies incomplete ingredients, unsafe links and numeric errors", () => {
  const fields = new FormData();
  for (const [key, value] of Object.entries({
    title: " ", sourceUrl: "data:text/plain,hello", row: "2", "unit-2": "kg",
    servings: "0", prepMinutes: "1.5", fat_g: "-1", kcal: "five",
  })) fields.set(key, value);
  const { errors } = readRecipeForm(fields, {});
  assert.deepEqual(Object.keys(errors).sort(), ["fat_g", "item-2", "kcal", "prepMinutes", "servings", "sourceUrl", "title"]);
});

test("structured recipe import and the no-recipe fallback retain their source", () => {
  const url = "https://example.org/recipes";
  const parsed = parseRecipeHtml(`<script type="application/ld+json">{
    "@type":"Recipe", "name":"Toast", "recipeIngredient":["2 slices of bread"],
    "recipeInstructions":["Slice the bread", "Toast"], "cookTime":"PT5M", "nutrition":{"calories":"170 kcal"}
  }</script>`, url);
  assert.equal(parsed.title, "Toast");
  assert.equal(parsed.cookMinutes, 5);
  assert.equal(parsed.steps.length, 2);
  assert.equal(parsed.nutrition.kcal, 170);
  assert.equal(parsed.sourceUrl, url);
  assert.equal(parseRecipeHtml("<html/>", url).sourceUrl, url);
});

test("shopping preserves aggregation and separate units across recipes", () => {
  const lines = buildGrocery(["Soup", "Sauce"].map((title, i) => ({
    title, ingredients: [
      { item: "Tomatoes", unit: "g", quantity: i ? "200" : "100" },
      { item: "Tomatoes", unit: "tins", quantity: "1" },
    ],
  })));
  assert.deepEqual(lines.map(line => line.quantity), ["300", "2"]);
  assert.deepEqual(lines[0].recipes, ["Soup", "Sauce"]);
});

test("permission-driven controls follow family roles", () => {
  for (const role of ["child", "adult", "owner"] as const) {
    assert.equal(can(role, "rate"), true);
    for (const action of ["addRecipe", "editRecipe", "createPlan", "suggestPlan", "decideRecipe", "tickGrocery", "decideTweak"] as const)
      assert.equal(can(role, action), role !== "child");
    for (const action of ["manageAllowlist", "approvePlan", "reopenPlan", "resolveSuggestion", "deleteRecipe", "manageGoals"] as const)
      assert.equal(can(role, action), role === "owner");
  }
});

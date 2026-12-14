import assert from "node:assert/strict";
import { test } from "node:test";
import { HttpError } from "../src/lib/access";
import { blankNutrition } from "../src/lib/types";
import { dayNutrition, recommendedFor } from "../src/lib/goals";
import { matchPeople, slotsForHousehold, slotsForPerson } from "../src/lib/meals";

const family = [
  { id: "user_james", name: "James", email: "james@example.com" },
  { id: "user_carla", name: "Carla", email: "carla@example.com" },
  { id: "user_edward", name: "Edward", email: "edward@example.com" },
];

test("a person's plate overrides the shared meal and leaves everyone else on it", () => {
  const slots = [
    { meal: "dinner", audience: "everyone", people: [], title: "Roast chicken" },
    { meal: "dinner", audience: "selected", people: [{ id: "user_edward", name: "Edward" }], title: "Plain chicken" },
    { meal: "lunch", audience: "selected", people: [{ id: "user_edward", name: "Edward" }], title: "School lunch" },
    { meal: "breakfast", audience: "everyone", people: [], title: "Eggs" },
  ];
  const edward = slotsForPerson(slots, "user_edward");
  assert.deepEqual(edward.map((slot) => slot.title), ["Eggs", "School lunch", "Plain chicken"]);
  const james = slotsForPerson(slots, "user_james");
  assert.deepEqual(james.map((slot) => slot.title), ["Eggs", "Roast chicken"]);
  assert.equal(slotsForHousehold(slots)[0].title, "Eggs");
  assert.equal(slotsForHousehold(slots).filter((slot) => slot.meal === "dinner")[0].title, "Roast chicken");
});

test("meal names resolve to one person, or stay shared", () => {
  assert.deepEqual(matchPeople(family, null), { audience: "everyone", userIds: [] });
  assert.deepEqual(matchPeople(family, []), { audience: "everyone", userIds: [] });
  assert.deepEqual(matchPeople(family, ["Edward", "carla@example.com"]), {
    audience: "selected",
    userIds: ["user_edward", "user_carla"],
  });
  assert.throws(() => matchPeople(family, ["Sam"]), (error: unknown) => error instanceof HttpError && /No one/.test(error.message));
  assert.throws(() => matchPeople(family, ["everyone"]), (error: unknown) => error instanceof HttpError);
});

test("recommended goals are the published figures", () => {
  const james = recommendedFor("James")!;
  assert.equal(james.kcal, 2300);
  assert.equal(james.proteinG, 160);
  assert.equal(james.fatG, 70);
  assert.equal(james.carbsG, 255);
  assert.equal(james.fibreG, 30);
  assert.equal(james.fibreBound, "min");
  assert.equal(james.sugarsG, null);
  const carla = recommendedFor("Carla")!;
  assert.equal(carla.kcal, 2000);
  assert.equal(carla.proteinG, 50);
  assert.equal(carla.proteinBound, "min");
  assert.equal(carla.carbsG, 260);
  assert.equal(carla.carbsBound, "min");
  assert.equal(carla.fatG, 70);
  assert.equal(carla.fatBound, "max");
  assert.equal(carla.sugarsG, 90);
  assert.equal(carla.saltG, 6);
  assert.equal(carla.fibreG, 30);
  const edward = recommendedFor("Edward Taylor")!;
  assert.equal(edward.kcal, 2500);
  assert.equal(edward.proteinG, 42.1);
  assert.equal(edward.proteinBound, "min");
  assert.equal(edward.carbsG, 333);
  assert.equal(edward.fatG, 97);
  assert.equal(edward.fatBound, "max");
  assert.equal(edward.fibreG, 25);
  assert.equal(edward.sugarsG, 33);
  assert.equal(edward.sugarsLabel, "Free sugars");
  assert.equal(edward.saltG, 6);
  assert.equal(recommendedFor("Sam"), null);
});

test("a day sums recipe servings, falls back to the meal figure, and names what is missing", () => {
  const goal = recommendedFor("James")!;
  const rows = dayNutrition([
    { meal: "breakfast", title: "Eggs", kcal: 400, proteinG: 20, recipeNutrition: null },
    {
      meal: "dinner",
      title: "Roast",
      kcal: 779,
      proteinG: 54,
      recipeNutrition: { ...blankNutrition(), kcal: 500, protein_g: 40 },
    },
  ], goal);
  const energy = rows.find((row) => row.key === "kcal")!;
  const protein = rows.find((row) => row.key === "protein_g")!;
  const fibre = rows.find((row) => row.key === "fibre_g")!;
  assert.equal(energy.actual, 900);
  assert.equal(energy.status, "short");
  assert.match(energy.detail, /Short by/);
  assert.equal(protein.actual, 60);
  assert.equal(fibre.actual, null);
  assert.equal(fibre.status, "missing");
  assert.match(fibre.detail, /No data for fibre/);
  const partial = dayNutrition([
    { meal: "breakfast", title: "Eggs", kcal: 400, proteinG: 20, recipeNutrition: null },
    { meal: "dinner", title: "Plain", kcal: null, proteinG: null, recipeNutrition: null },
  ], goal);
  assert.match(partial.find((row) => row.key === "kcal")!.detail, /No data for dinner/);
  assert.equal(partial.find((row) => row.key === "sugars_g"), undefined);
});

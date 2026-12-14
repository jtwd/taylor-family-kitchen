import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { blankNutrition } from "../src/lib/types";
import { parseLibraryExport } from "../src/lib/parse-library";
import { WEEK } from "./week-data";

const LIMIT = 900_000;
const OUT_DIR = "deploy";

const PEOPLE = [
  { id: "user_james", name: "James", role: "owner", email: "{{JAMES_EMAIL}}" },
  { id: "user_carla", name: "Carla", role: "adult", email: "{{CARLA_EMAIL}}" },
  { id: "user_edward", name: "Edward", role: "child", email: "{{EDWARD_EMAIL}}" },
] as const;

const NAME_TO_ID: Record<string, string> = {
  James: "user_james",
  Carla: "user_carla",
  Edward: "user_edward",
};

function sqlString(value: string | null | undefined): string {
  if (value == null || value === "") return "null";
  return `'${value.replace(/'/g, "''")}'`;
}

function sqlJson(value: unknown): string {
  return `${sqlString(JSON.stringify(value))}::jsonb`;
}

function sqlTextArray(values: string[]): string {
  if (!values.length) return "'{}'::text[]";
  return `ARRAY[${values.map((value) => sqlString(value)).join(", ")}]::text[]`;
}

function sqlInt(value: number | null | undefined): string {
  return value == null ? "null" : String(Math.round(value));
}

function sqlBool(value: boolean): string {
  return value ? "true" : "false";
}

type Slot = {
  meal: "breakfast" | "lunch" | "dinner";
  title?: string;
  kcal?: number;
  proteinG?: number;
  minutes?: number;
  notes?: string;
  edwardAtSchool?: boolean;
  carlaPreppedNightBefore?: boolean;
  recipeSlug?: string;
  photo?: string;
  photoCredit?: string;
};

function main() {
  const parsed = parseLibraryExport(JSON.parse(readFileSync("data/recipe-library-export.json", "utf8")));
  if (parsed.length !== 14) throw new Error(`Expected 14 recipes, parsed ${parsed.length}.`);

  const slugToId = new Map<string, number>();
  parsed.forEach((recipe, index) => slugToId.set(recipe.slug, index + 1));

  const mediaFiles = [
    WEEK.hero,
    ...Object.values({
      "sunday-roast-chicken": "mon-roast-chicken.jpg",
      "thai-red-curry-with-roast-leftovers": "tue-thai-curry.jpg",
      "pepperoni-pizza-night-no-yeast-pizza": "wed-pepperoni-pizza.jpg",
      "chicken-fajitas": "thu-chicken-fajitas.jpg",
      "crispy-fish-chips-and-mushy-peas": "fri-fish-and-chips.jpg",
      "corned-beef-hash": "sat-corned-beef-hash.jpg",
    }),
  ];
  const uniqueFiles = [...new Set(mediaFiles)];
  const fileToId = new Map(uniqueFiles.map((file, index) => [file, index + 1]));

  const statements: string[] = [];
  statements.push(readFileSync("src/db/sql/0001_init.sql", "utf8").trim());

  for (const person of PEOPLE) {
    statements.push(`insert into "user" (id, name, email, email_verified, image, role, created_at, updated_at)
values (${sqlString(person.id)}, ${sqlString(person.name)}, ${sqlString(person.email)}, true, null, ${sqlString(person.role)}, now(), now())
on conflict (id) do update set
  name = excluded.name,
  email = excluded.email,
  role = excluded.role,
  email_verified = true,
  updated_at = now();`);
    statements.push(`insert into allowlist (email, name, role, created_at)
values (${sqlString(person.email)}, ${sqlString(person.name)}, ${sqlString(person.role)}, now())
on conflict (email) do update set name = excluded.name, role = excluded.role;`);
  }

  for (const file of uniqueFiles) {
    const id = fileToId.get(file)!;
    const hex = readFileSync(`data/photos/${file}`).toString("hex");
    statements.push(`insert into media (id, mime, bytes, created_at)
overriding system value
values (${id}, 'image/jpeg', decode('${hex}', 'hex'), now())
on conflict (id) do update set mime = excluded.mime, bytes = excluded.bytes;`);
  }

  for (const recipe of parsed) {
    const id = slugToId.get(recipe.slug)!;
    const nutrition = { ...blankNutrition(), kcal: recipe.kcal, protein_g: recipe.protein };
    statements.push(`insert into recipes (
  id, slug, title, description, source_kind, source_label, source_url, servings, servings_label,
  prep_minutes, cook_minutes, ingredients, steps, tags, edward_plain, unscored_note, notes,
  nutrition, nutrition_source, nutrition_label, status, from_library, proposed_by, created_at, updated_at
) overriding system value values (
  ${id}, ${sqlString(recipe.slug)}, ${sqlString(recipe.title)}, null, ${sqlString(recipe.sourceKind)},
  ${sqlString(recipe.sourceLabel)}, ${sqlString(recipe.sourceUrl)}, ${sqlInt(recipe.servings)},
  ${sqlString(recipe.servingsLabel)}, ${sqlInt(recipe.prepMinutes)}, ${sqlInt(recipe.cookMinutes)},
  ${sqlJson(recipe.ingredients)}, ${sqlJson(recipe.steps)}, ${sqlTextArray(recipe.tags)},
  ${sqlString(recipe.edwardPlain)}, ${sqlString(recipe.unscoredNote)}, ${sqlString(recipe.notes)},
  ${sqlJson(nutrition)}, 'library', ${sqlString(recipe.nutritionLabel)}, ${sqlString(recipe.status)},
  true, null, now(), now()
) on conflict (slug) do update set
  title = excluded.title,
  source_kind = excluded.source_kind,
  source_label = excluded.source_label,
  source_url = excluded.source_url,
  servings = excluded.servings,
  servings_label = excluded.servings_label,
  prep_minutes = excluded.prep_minutes,
  cook_minutes = excluded.cook_minutes,
  ingredients = excluded.ingredients,
  steps = excluded.steps,
  tags = excluded.tags,
  edward_plain = excluded.edward_plain,
  unscored_note = excluded.unscored_note,
  notes = excluded.notes,
  nutrition = excluded.nutrition,
  nutrition_source = excluded.nutrition_source,
  nutrition_label = excluded.nutrition_label,
  status = excluded.status,
  from_library = true,
  updated_at = now();`);

    for (const rating of recipe.ratings) {
      const userId = NAME_TO_ID[rating.name];
      if (!userId) throw new Error(`No user for rating ${rating.name}`);
      statements.push(`insert into ratings (recipe_id, user_id, score, origin, updated_at)
values (${id}, ${sqlString(userId)}, ${rating.score}, 'library', now())
on conflict (recipe_id, user_id) do nothing;`);
    }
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
  let imageId = 1;
  for (const [slug, photo] of Object.entries(photoBySlug)) {
    const recipeId = slugToId.get(slug);
    const mediaId = fileToId.get(photo.file);
    if (!recipeId || !mediaId) throw new Error(`Missing photo link for ${slug}`);
    statements.push(`insert into recipe_images (id, recipe_id, media_id, alt, credit, position)
overriding system value
values (${imageId}, ${recipeId}, ${mediaId}, ${sqlString(slug)}, ${sqlString(photo.credit)}, 0)
on conflict (id) do update set recipe_id = excluded.recipe_id, media_id = excluded.media_id, alt = excluded.alt, credit = excluded.credit;`);
    imageId += 1;
  }

  statements.push(`insert into meal_plans (
  id, week_start, status, edward_week, nutrition_notes, deck_figures, shop_note,
  hero_media_id, hero_credit, created_by, approved_by, approved_at, created_at, updated_at
) overriding system value values (
  1, '2026-12-14', 'approved', true, ${sqlString(WEEK.nutritionNotes)}, ${sqlString(WEEK.deckFigures)},
  ${sqlString(WEEK.shopNote)}, ${fileToId.get(WEEK.hero)}, ${sqlString(WEEK.heroCredit)}, 'import',
  'user_james', '2026-12-13 18:00:00+00', now(), now()
) on conflict (week_start) do update set
  edward_week = excluded.edward_week,
  nutrition_notes = excluded.nutrition_notes,
  deck_figures = excluded.deck_figures,
  shop_note = excluded.shop_note,
  hero_media_id = excluded.hero_media_id,
  hero_credit = excluded.hero_credit;`);

  let dayId = 1;
  let slotId = 1;
  for (const day of WEEK.days) {
    statements.push(`insert into plan_days (
  id, plan_id, day_index, training, prep_note, james_kcal, james_protein_g, james_fat_g, james_carbs_g, james_fibre_g
) overriding system value values (
  ${dayId}, 1, ${day.dayIndex}, ${sqlString(day.training)}, ${sqlString(day.prepNote)},
  ${sqlInt(day.jamesKcal)}, ${sqlInt(day.jamesProteinG)}, ${sqlInt(day.jamesFatG)},
  ${sqlInt(day.jamesCarbsG)}, ${sqlInt(day.jamesFibreG)}
) on conflict (plan_id, day_index) do update set
  training = excluded.training,
  prep_note = excluded.prep_note,
  james_kcal = excluded.james_kcal,
  james_protein_g = excluded.james_protein_g,
  james_fat_g = excluded.james_fat_g,
  james_carbs_g = excluded.james_carbs_g,
  james_fibre_g = excluded.james_fibre_g;`);
    dayId += 1;
    for (const slot of day.slots as Slot[]) {
      const recipeId = slot.recipeSlug ? slugToId.get(slot.recipeSlug) : null;
      if (slot.recipeSlug && !recipeId) throw new Error(`No recipe ${slot.recipeSlug}`);
      const mediaId = slot.photo ? fileToId.get(slot.photo) : null;
      statements.push(`insert into meal_slots (
  id, plan_id, day_index, meal, recipe_id, title, notes, kcal, protein_g, minutes,
  edward_at_school, carla_prepped_night_before, media_id, photo_credit
) overriding system value values (
  ${slotId}, 1, ${day.dayIndex}, ${sqlString(slot.meal)}, ${recipeId ?? "null"}, ${sqlString(slot.title)},
  ${sqlString(slot.notes)}, ${sqlInt(slot.kcal)}, ${sqlInt(slot.proteinG)}, ${sqlInt(slot.minutes)},
  ${sqlBool(Boolean(slot.edwardAtSchool))}, ${sqlBool(Boolean(slot.carlaPreppedNightBefore))},
  ${mediaId ?? "null"}, ${sqlString(slot.photoCredit)}
) on conflict (id) do update set
  recipe_id = excluded.recipe_id,
  title = excluded.title,
  notes = excluded.notes,
  kcal = excluded.kcal,
  protein_g = excluded.protein_g,
  minutes = excluded.minutes,
  edward_at_school = excluded.edward_at_school,
  carla_prepped_night_before = excluded.carla_prepped_night_before,
  media_id = excluded.media_id,
  photo_credit = excluded.photo_credit;`);
      slotId += 1;
    }
  }

  WEEK.tweaks.forEach((body, index) => {
    statements.push(`insert into edward_tweaks (id, plan_id, body, decision, decided_by, decided_at, position)
overriding system value
values (${index + 1}, 1, ${sqlString(body)}, 'pending', null, null, ${index})
on conflict (id) do update set body = excluded.body, position = excluded.position;`);
  });

  statements.push(readFileSync("src/db/sql/0002_person_meals.sql", "utf8").trim());

  statements.push(`select setval(pg_get_serial_sequence('media', 'id'), (select max(id) from media));
select setval(pg_get_serial_sequence('recipes', 'id'), (select max(id) from recipes));
select setval(pg_get_serial_sequence('recipe_images', 'id'), (select max(id) from recipe_images));
select setval(pg_get_serial_sequence('meal_plans', 'id'), (select max(id) from meal_plans));
select setval(pg_get_serial_sequence('plan_days', 'id'), (select max(id) from plan_days));
select setval(pg_get_serial_sequence('meal_slots', 'id'), (select max(id) from meal_slots));
select setval(pg_get_serial_sequence('edward_tweaks', 'id'), (select max(id) from edward_tweaks));`);

  const joined = statements.join("\n\n");
  if (joined.includes("@")) {
    const hits = joined.match(/\S*@\S*/g) ?? [];
    throw new Error(`Refusing to write SQL that contains an email address: ${hits.slice(0, 5).join(", ")}`);
  }
  for (const token of ["{{JAMES_EMAIL}}", "{{CARLA_EMAIL}}", "{{EDWARD_EMAIL}}"]) {
    if (!joined.includes(token)) throw new Error(`Missing placeholder ${token}`);
  }

  mkdirSync(OUT_DIR, { recursive: true });
  for (const name of readdirSync(OUT_DIR)) {
    if (/^supabase-setup(-\d+)?\.sql$/.test(name)) rmSync(`${OUT_DIR}/${name}`);
  }

  const files = pack(statements);
  files.forEach((body, index) => {
    const name = files.length === 1 ? "supabase-setup.sql" : `supabase-setup-${String(index + 1).padStart(2, "0")}.sql`;
    const header = files.length === 1
      ? "-- Generated by npm run export:sql. Apply after replacing {{JAMES_EMAIL}}, {{CARLA_EMAIL}} and {{EDWARD_EMAIL}}.\n-- Idempotent. Photos are bytea. No real email addresses are stored in this file.\n\n"
      : `-- Generated by npm run export:sql. Part ${index + 1} of ${files.length}. Apply in this order after replacing {{JAMES_EMAIL}}, {{CARLA_EMAIL}} and {{EDWARD_EMAIL}}.\n\n`;
    const path = `${OUT_DIR}/${name}`;
    writeFileSync(path, header + body);
    const bytes = Buffer.byteLength(header + body);
    if (bytes > LIMIT) throw new Error(`${path} is ${bytes} bytes, over ${LIMIT}`);
    console.log(`${path} ${bytes} bytes`);
  });
}

function pack(statements: string[]): string[] {
  const files: string[] = [];
  let current = "";
  for (const statement of statements) {
    const piece = `${statement.trim()}\n`;
    if (Buffer.byteLength(piece) > LIMIT) {
      throw new Error(`A single statement is ${Buffer.byteLength(piece)} bytes.`);
    }
    if (current && Buffer.byteLength(current) + Buffer.byteLength(piece) + 1 > LIMIT) {
      files.push(current);
      current = piece;
    } else {
      current += (current ? "\n" : "") + piece;
    }
  }
  if (current) files.push(current);
  return files;
}

main();

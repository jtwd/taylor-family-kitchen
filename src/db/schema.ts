import { relations, sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  customType,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import type { Ingredient, Nutrition } from "@/lib/types";

const bytea = customType<{ data: Buffer; default: false }>({
  dataType() {
    return "bytea";
  },
});

const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: text("role").notNull().default("child"),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const session = pgTable(
  "session",
  {
    id: text("id").primaryKey(),
    expiresAt: ts("expires_at").notNull(),
    token: text("token").notNull().unique(),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [index("session_user_id_idx").on(table.userId)],
);

export const account = pgTable(
  "account",
  {
    id: text("id").primaryKey(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: ts("access_token_expires_at"),
    refreshTokenExpiresAt: ts("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (table) => [index("account_user_id_idx").on(table.userId)],
);

export const verification = pgTable(
  "verification",
  {
    id: text("id").primaryKey(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: ts("expires_at").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (table) => [index("verification_identifier_idx").on(table.identifier)],
);

export const rateLimit = pgTable("rate_limit", {
  id: text("id").primaryKey(),
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
});

export const userRelations = relations(user, ({ many }) => ({
  sessions: many(session),
  accounts: many(account),
}));

export const sessionRelations = relations(session, ({ one }) => ({
  user: one(user, { fields: [session.userId], references: [user.id] }),
}));

export const accountRelations = relations(account, ({ one }) => ({
  user: one(user, { fields: [account.userId], references: [user.id] }),
}));

export const allowlist = pgTable("allowlist", {
  email: text("email").primaryKey(),
  name: text("name").notNull(),
  role: text("role").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const signInLinks = pgTable(
  "sign_in_links",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    email: text("email").notNull(),
    url: text("url").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (table) => [index("sign_in_links_email_idx").on(table.email, table.createdAt)],
);

export const media = pgTable("media", {
  id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
  mime: text("mime").notNull(),
  bytes: bytea("bytes").notNull(),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const recipes = pgTable(
  "recipes",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    description: text("description"),
    sourceKind: text("source_kind"),
    sourceLabel: text("source_label"),
    sourceUrl: text("source_url"),
    servings: integer("servings"),
    servingsLabel: text("servings_label"),
    prepMinutes: integer("prep_minutes"),
    cookMinutes: integer("cook_minutes"),
    ingredients: jsonb("ingredients").$type<Ingredient[]>().notNull(),
    steps: jsonb("steps").$type<string[]>().notNull(),
    tags: text("tags").array().notNull(),
    edwardPlain: text("edward_plain"),
    unscoredNote: text("unscored_note"),
    notes: text("notes"),
    nutrition: jsonb("nutrition").$type<Nutrition | null>(),
    nutritionSource: text("nutrition_source"),
    nutritionLabel: text("nutrition_label"),
    status: text("status").notNull(),
    fromLibrary: boolean("from_library").notNull().default(false),
    proposedBy: text("proposed_by"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (table) => [index("recipes_status_idx").on(table.status)],
);

export const recipeImages = pgTable(
  "recipe_images",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    recipeId: bigint("recipe_id", { mode: "number" })
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    mediaId: bigint("media_id", { mode: "number" })
      .notNull()
      .references(() => media.id, { onDelete: "cascade" }),
    alt: text("alt"),
    credit: text("credit"),
    position: integer("position").notNull().default(0),
  },
  (table) => [
    index("recipe_images_recipe_id_idx").on(table.recipeId),
    index("recipe_images_media_id_idx").on(table.mediaId),
  ],
);

export const ratings = pgTable(
  "ratings",
  {
    recipeId: bigint("recipe_id", { mode: "number" })
      .notNull()
      .references(() => recipes.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    score: smallint("score").notNull(),
    origin: text("origin").notNull().default("member"),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.recipeId, table.userId] }),
    index("ratings_user_id_idx").on(table.userId),
  ],
);

export const mealPlans = pgTable(
  "meal_plans",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    weekStart: date("week_start").notNull().unique(),
    status: text("status").notNull(),
    edwardWeek: boolean("edward_week").notNull(),
    nutritionNotes: text("nutrition_notes"),
    deckFigures: text("deck_figures"),
    shopNote: text("shop_note"),
    heroMediaId: bigint("hero_media_id", { mode: "number" }).references(() => media.id, {
      onDelete: "set null",
    }),
    heroCredit: text("hero_credit"),
    createdBy: text("created_by"),
    approvedBy: text("approved_by").references(() => user.id),
    approvedAt: ts("approved_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
  },
  (table) => [index("meal_plans_approved_by_idx").on(table.approvedBy)],
);

export const planDays = pgTable(
  "plan_days",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    planId: bigint("plan_id", { mode: "number" })
      .notNull()
      .references(() => mealPlans.id, { onDelete: "cascade" }),
    dayIndex: smallint("day_index").notNull(),
    training: text("training"),
    prepNote: text("prep_note"),
    jamesKcal: integer("james_kcal"),
    jamesProteinG: integer("james_protein_g"),
    jamesFatG: integer("james_fat_g"),
    jamesCarbsG: integer("james_carbs_g"),
    jamesFibreG: integer("james_fibre_g"),
  },
  (table) => [uniqueIndex("plan_days_plan_day_idx").on(table.planId, table.dayIndex)],
);

export const mealSlots = pgTable(
  "meal_slots",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    planId: bigint("plan_id", { mode: "number" })
      .notNull()
      .references(() => mealPlans.id, { onDelete: "cascade" }),
    dayIndex: smallint("day_index").notNull(),
    meal: text("meal").notNull(),
    recipeId: bigint("recipe_id", { mode: "number" }).references(() => recipes.id, {
      onDelete: "set null",
    }),
    title: text("title"),
    notes: text("notes"),
    kcal: integer("kcal"),
    proteinG: integer("protein_g"),
    minutes: smallint("minutes"),
    edwardAtSchool: boolean("edward_at_school").notNull().default(false),
    carlaPreppedNightBefore: boolean("carla_prepped_night_before").notNull().default(false),
    mediaId: bigint("media_id", { mode: "number" }).references(() => media.id, {
      onDelete: "set null",
    }),
    photoCredit: text("photo_credit"),
    audience: text("audience").notNull().default("everyone"),
  },
  (table) => [
    uniqueIndex("meal_slots_shared_meal_idx")
      .on(table.planId, table.dayIndex, table.meal)
      .where(sql`audience = 'everyone'`),
    index("meal_slots_recipe_id_idx").on(table.recipeId),
    index("meal_slots_media_id_idx").on(table.mediaId),
  ],
);

export const mealSlotPeople = pgTable(
  "meal_slot_people",
  {
    slotId: bigint("slot_id", { mode: "number" })
      .notNull()
      .references(() => mealSlots.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
  },
  (table) => [
    primaryKey({ columns: [table.slotId, table.userId] }),
    index("meal_slot_people_user_id_idx").on(table.userId),
  ],
);

export const nutritionGoals = pgTable("nutrition_goals", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  kcal: doublePrecision("kcal"),
  kcalBound: text("kcal_bound").notNull().default("target"),
  proteinG: doublePrecision("protein_g"),
  proteinBound: text("protein_bound").notNull().default("min"),
  carbsG: doublePrecision("carbs_g"),
  carbsBound: text("carbs_bound").notNull().default("min"),
  fatG: doublePrecision("fat_g"),
  fatBound: text("fat_bound").notNull().default("max"),
  fibreG: doublePrecision("fibre_g"),
  fibreBound: text("fibre_bound").notNull().default("min"),
  sugarsG: doublePrecision("sugars_g"),
  sugarsBound: text("sugars_bound").notNull().default("max"),
  sugarsLabel: text("sugars_label").notNull().default("Sugars"),
  saltG: doublePrecision("salt_g"),
  saltBound: text("salt_bound").notNull().default("max"),
  sourceNote: text("source_note").notNull(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const planSuggestions = pgTable(
  "plan_suggestions",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    planId: bigint("plan_id", { mode: "number" })
      .notNull()
      .references(() => mealPlans.id, { onDelete: "cascade" }),
    slotId: bigint("slot_id", { mode: "number" }).references(() => mealSlots.id, {
      onDelete: "set null",
    }),
    authorId: text("author_id")
      .notNull()
      .references(() => user.id),
    body: text("body").notNull(),
    status: text("status").notNull().default("pending"),
    resolvedBy: text("resolved_by").references(() => user.id),
    resolvedAt: ts("resolved_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (table) => [
    index("plan_suggestions_plan_id_idx").on(table.planId),
    index("plan_suggestions_author_id_idx").on(table.authorId),
    index("plan_suggestions_slot_id_idx").on(table.slotId),
    index("plan_suggestions_resolved_by_idx").on(table.resolvedBy),
  ],
);

export const edwardTweaks = pgTable(
  "edward_tweaks",
  {
    id: bigint("id", { mode: "number" }).generatedAlwaysAsIdentity().primaryKey(),
    planId: bigint("plan_id", { mode: "number" })
      .notNull()
      .references(() => mealPlans.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    decision: text("decision").notNull().default("pending"),
    decidedBy: text("decided_by").references(() => user.id),
    decidedAt: ts("decided_at"),
    position: integer("position").notNull().default(0),
  },
  (table) => [
    index("edward_tweaks_plan_id_idx").on(table.planId),
    index("edward_tweaks_decided_by_idx").on(table.decidedBy),
  ],
);

export const groceryChecks = pgTable(
  "grocery_checks",
  {
    planId: bigint("plan_id", { mode: "number" })
      .notNull()
      .references(() => mealPlans.id, { onDelete: "cascade" }),
    itemKey: text("item_key").notNull(),
    checked: boolean("checked").notNull().default(true),
  },
  (table) => [primaryKey({ columns: [table.planId, table.itemKey] })],
);

export const schema = {
  user,
  session,
  account,
  verification,
  rateLimit,
  userRelations,
  sessionRelations,
  accountRelations,
  allowlist,
  signInLinks,
  media,
  recipes,
  recipeImages,
  ratings,
  mealPlans,
  planDays,
  mealSlots,
  mealSlotPeople,
  nutritionGoals,
  planSuggestions,
  edwardTweaks,
  groceryChecks,
};

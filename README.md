# Taylor Family Kitchen

A weekly menu and shared recipe book for a family in Devizes. Built with Next.js App Router, React, TypeScript and PostgreSQL.

![The weekly menu with seven days side by side and the current day highlighted](docs/screenshots/menu-desktop.png)

[Design system and route guide](docs/design.md) · [Browser checks and before-and-after screenshots](docs/verification.md)

## Using the kitchen

- **Weekly menu** opens the current London week, then the next available week or the latest recorded one. Use the arrows to move a week at a time. **Today** returns to the current week and day. Signed in, the week shows your own breakfast, lunch and dinner. James can switch to Carla, Edward or everyone. **Today’s nutrition** compares that day’s plates with your daily goals. **Day details** brings up preparation, nutrition, training, family notes and photo credits. **Week details** contains the cover, its credit and any available draft or reopening controls.
- **Shopping list** groups ingredients by recipe or alphabetically. Tick an item to save it for everyone. Hide bought items to work through what remains.
- **Recipes** searches names, descriptions, ingredients and family variations. Combine a status, tag, family member and rating. Clear individual filters or reset them all. Switching between grid and list keeps the search.
- **Cook** jumps to the ingredient checklist on small screens. Tick off ingredients and numbered steps independently. Those ticks last for the open recipe. Family ratings are saved separately. Choosing the same rating again clears it.
- **Add recipe** starts from a web page, a photograph or a blank form. Check the details and sources before saving. **Approvals** collects proposed recipes, draft menus and unresolved changes. Owners manage sign-in access under **Family**.
- The interface follows the device’s light or dark appearance. Use the account control in the header to see your role or sign out.

Plans run Monday to Sunday. Edward is here every other week starting from the week of 14 December 2026. Those menus mark his weekday lunches at school. Carla’s weekday lunch notes indicate which meals are prepared the night before.

## Who can do what

Sign-in uses a single-use email link. Only addresses on the family list can sign in. The server enforces these permissions in addition to the controls shown in the app.

| Action | Owner | Adult | Child |
|---|:---:|:---:|:---:|
| See the plan, shopping list and library | Yes | Yes | Yes |
| Rate library recipes and use the cooking checklists | Yes | Yes | Yes |
| Add, import or edit recipes through the UI | Yes | Yes | — |
| Review and accept or drop Chef’s proposals | Yes | Yes | — |
| Create drafts and suggest changes before approval | Yes | Yes | — |
| Tick shopping items and record decisions for Edward | Yes | Yes | — |
| Accept or reject suggestions, approve or reopen a week | Yes | — | — |
| Manage the family list and roles | Yes | — | — |
| Edit each person’s daily nutrition goals | Yes | — | — |
| Delete a recipe via the app API | Yes | — | — |

A menu starts as **Draft** or **Proposed**. A new suggestion moves it to **Changes suggested**. An owner can approve the week once every suggestion has a decision. To change an approved week, reopen it as a draft.

## Run it locally

Use Node 22 and PostgreSQL 16. Start a local database with Docker Compose or supply a separate local PostgreSQL URL. Use a fresh database for the sample data.

```bash
docker compose up -d
cp .env.example .env
```

Set the local database URL in `.env` and use these example addresses for a first run.

```
JAMES_EMAIL=james@example.com
CARLA_EMAIL=carla@example.com
EDWARD_EMAIL=edward@example.com
MAGIC_LINK_DEV_PREVIEW=true
```

Generate separate random values for the two secrets and set them in `.env`.

```bash
openssl rand -base64 32    # BETTER_AUTH_SECRET
openssl rand -hex 32       # CHEF_API_KEY
```

Install from the lockfile and start the app.

```bash
npm ci
npm run migrate
npm run seed
npm run dev
```

Open http://localhost:3000 and sign in with one of those addresses. With `MAGIC_LINK_DEV_PREVIEW=true` the link is shown on the sign-in page and printed in the server log. Turn that off once Resend is configured.

`npm run seed` reads `data/recipe-library-export.json` (the Google Doc export) and the week of 14 December 2026 transcribed from the picture deck. It imports 14 recipes. The only scores in the library are Nigella's orzo: James 2, Carla 2, Edward doesn't like. A dash is left unrated, including where the doc says Edward likes something but hasn't scored it. Re-running the seed refreshes the imported recipe text and will not overwrite a rating someone has since saved in the app. If the week plan is already there, it is left alone.

## Run checks

Run `npm run typecheck` and `npm test` first. The production browser suite needs a built app, a free local port 3000, a Chromium browser and the PostgreSQL binaries `initdb` and `pg_ctl` on `PATH`. Run it as a non-root user. Stop the dev server first.

```bash
npm run build
npm run check:permissions:isolated
npm run check:ui
npm run check:views
npm run check:keyboard
```

These checks start fresh local databases and use example accounts. The original `npm run check:permissions` command still targets a running app and writes test data. Only use it against a disposable instance. See the [verification guide](docs/verification.md) for browser options and screenshot capture.

Run `TEST_TRANSACTION_POOL=1 npm run check:ui` to exercise the Vercel database settings. This needs a free local port 6543. It starts an isolated PostgreSQL instance there and checks simultaneous grid and list views in two signed-in tabs. It exercises the driver settings locally without contacting Supabase.

## Deploy on the free tiers

The app is a Next.js server. It talks to Postgres with the `DATABASE_URL` connection string. It does not use the Supabase client in the browser, and it does not need a storage bucket: photos are stored in Postgres, which is enough for a family library on the free database allowance.

### Accounts

1. **Vercel Hobby** — hosts the Next.js app. https://vercel.com
2. **Supabase** — free project, used as Postgres. https://supabase.com
3. **Resend** — free tier, sends the sign-in emails. https://resend.com
4. **Optional: Google AI Studio** (or any OpenAI-compatible vision API with a free tier) — only if you want a photo of a cookbook page to be read for you. Without it, the photo is saved and you type the recipe.

You do not need a Supabase Auth setup or a storage bucket. Magic links are sent by this app. If you would rather not use Resend, any mail provider that can be swapped into `sendMagicLink` in `src/lib/auth.ts` will do; until then, local preview is the fallback and production will refuse to sign anyone in rather than show the link.

### Supabase

Project ref `qjpjabqdhywrfdaggwxx` in `eu-west-2`. The deploy machine applies SQL through the Supabase management API. It does not open a direct Postgres connection, and the running app does not need `DIRECT_URL`.

`npm run export:sql` writes `deploy/supabase-setup.sql` (or `deploy/supabase-setup-01.sql` onwards if the file would pass 900 KB). The file creates the schema, including the Better Auth tables, and inserts the 14 recipes, their photos, the orzo ratings, the week of 14 December 2026, and the family list. Emails are the placeholders `{{JAMES_EMAIL}}`, `{{CARLA_EMAIL}}` and `{{EDWARD_EMAIL}}`. Replace those three strings with the real addresses, then apply the files in name order with `apply_migration` or `execute_sql`. Running it again is safe.

The app connects as the database owner through the transaction pooler. Row level security is enabled and there are no policies for the Data API, so the anon key cannot read the tables. Do not put `DATABASE_URL` in a `NEXT_PUBLIC_` variable.

After the setup files, apply [`src/db/sql/0002_person_meals.sql`](src/db/sql/0002_person_meals.sql) in the Supabase SQL editor. It adds per-person meals and daily nutrition goals. Existing plates, including the 18 entries on plan 1 for the week of 14 December 2026, stay shared. Running it again does not overwrite goals you have edited. `npm run migrate` applies it locally with the rest of `src/db/sql`.

### Vercel

Import the git repository on the Hobby plan.

| Setting | Value |
|---|---|
| Framework preset | Next.js |
| Root directory | repository root |
| Install command | `npm install` |
| Build command | `npm run build` |
| Output directory | leave empty (Next.js default) |
| Node.js version | 22.x |

Configure these environment variables for production.

| Variable | Format |
|---|---|
| `DATABASE_URL` | `postgresql://postgres.qjpjabqdhywrfdaggwxx:PASSWORD@HOST:6543/postgres?sslmode=require` — the transaction pooler URI from Project Settings → Database. User is `postgres.qjpjabqdhywrfdaggwxx`, port is `6543`, database is `postgres`, and `sslmode=require` is required. Copy `HOST` from that URI (`aws-0-eu-west-2.pooler.supabase.com` or `aws-1-…`). Percent-encode any reserved characters in the password. |
| `BETTER_AUTH_SECRET` | Output of `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | `https://<project>.vercel.app` with no trailing path. Leave unset on Preview. |
| `CHEF_API_KEY` | Output of `openssl rand -hex 32` |
| `RESEND_API_KEY` | `re_…` from Resend |
| `RESEND_FROM` | `Taylor Family Kitchen <onboarding@resend.dev>` until a domain is verified |

`JAMES_EMAIL`, `CARLA_EMAIL` and `EDWARD_EMAIL` are not read by the running app. They belong in the SQL file, not on Vercel. Leave `MAGIC_LINK_DEV_PREVIEW` unset. The sign-in page only shows a link when that variable is exactly `true`.

With the transaction pooler on port 6543, Postgres.js 4 sends one query at a time per connection and limits query waits to 20 seconds. The connection limit alone still allows several queries to be in flight on a single socket, which can stall the recipe library and subsequent page loads. Keep prepared statements and automatic type discovery disabled for this pooler.

`onboarding@resend.dev` only delivers to the Resend account owner. If Resend refuses the message, the sign-in page shows Resend's reason instead of failing with an empty error. The link expires after 15 minutes.

## Recipes

Every recipe has a title, description, source (website, TV show, cookbook, or your own), servings, prep and cook time, ingredients (quantity, unit, item), steps, tags, Edward's plain version, photos, and nutrition per serving: kcal, protein, carbohydrate, sugars, fat, saturates, fibre, salt, and when known calcium, iron and vitamin D.

Choose one of three entry methods under **Add recipe**.

1. **Paste a link.** The page is fetched and, when it contains a schema.org Recipe in JSON-LD, the form is filled in. You review it before it is saved. Nutrition on the page is kept. Sodium is converted to salt (salt grams = sodium grams × 2.5). Nutrients the page does not give are estimated, and the form says so.
2. **Photograph a page.** The picture is always saved. If `RECIPE_VISION_BASE_URL`, `RECIPE_VISION_API_KEY` and `RECIPE_VISION_MODEL` are set, they are sent to an OpenAI-compatible chat endpoint and the form is filled for you to check. If they are not set, you type the recipe in next to the photo.
3. **Type it in.** For your own recipes.

Library statuses are Would like to try, Trying this week, Our favourites, and Dropped. The default view hides proposed and dropped recipes. An adult or owner can review **Proposed by Chef** under Approvals or through the status filter. Accepting a recipe moves it to Would like to try.

### How nutrition is estimated

There is a small table in `src/lib/nutrition.ts` of rounded typical values per 100 g for foods this family actually cooks. It is not McCance & Widdowson and it is not a lab result. Quantities are parsed from the ingredient line (ranges use the midpoint; millilitres are treated as grams). Anything that cannot be matched is skipped, and the note lists those lines. On a recipe page, **Estimate missing nutrients** fills only the empty fields, so a figure from the library or from a website is not overwritten. The imported library itself only had calories and protein; those are stored as given, and the other nutrients are left blank until someone estimates or types them.

## Plans, Edward, and the shopping list

A meal is either shared by everyone or assigned to named people. A person’s own plate for that breakfast, lunch or dinner replaces the shared one on their plan. James can still open **Everyone** and see the household, with each separate plate named under the shared meal. Other people only see their own plan. The shopping list adds up the ingredients of each recipe on the plan once, including a plate that only one person eats. A leftover lunch does not add the recipe a second time. Breakfasts that are not saved as recipes are not on that list. The Asda order from the 14 December deck, including the prices in pounds, is kept under the list.

**Today’s nutrition** adds the day’s plates for the person you are viewing. A recipe contributes its per-serving nutrition. A meal that is not a recipe can still contribute the kcal and protein stored on that plate. A nutrient with no figure is **No data for …**, not zero. The bar is that total against the person’s daily goal. **Short by** and **over** mark a miss. **On track**, **Met** and **Within limit** mark a hit. A goal of “about” allows 10% either side. “At least” only flags a shortfall. “Up to” only flags an excess.

James edits the goals under **Family**. The starting figures are in `src/lib/goals.ts`, with the publication each one comes from:

| Person | Energy | Protein | Carbohydrate | Fat | Fibre | Sugars | Salt |
|---|---:|---:|---:|---:|---:|---:|---:|
| James | 2,300 kcal | 160 g | 255 g | 70 g | at least 30 g | — | — |
| Carla | 2,000 kcal | at least 50 g | at least 260 g | up to 70 g | at least 30 g | up to 90 g | up to 6 g |
| Edward | 2,500 kcal | at least 42.1 g | at least 333 g | up to 97 g | at least 25 g | up to 33 g free sugars | up to 6 g |

James’s row is his training plan. Carla’s is the UK Reference Intake for an average adult woman, plus the 30 g adult fibre recommendation from SACN. Edward’s is the PHE 2016 government dietary recommendations for a boy aged 11–14. Edward’s sugar goal is free sugars; a recipe may list total sugars, and the chart says so.

On an Edward week the plan can carry **For Edward** James and Carla tick each one as accepted or refused. The week of 14 December also has a short comparison with UK guidance for a boy of 11 to 14 (PHE Government Dietary Recommendations 2016, plus the NHS vitamin D supplement from October to March). The deck's own figures are behind "Figures from the deck".

## Chef, the bot API

Send `Authorization: Bearer $CHEF_API_KEY` on every request. Chef can create and update recipes, attach photos, propose a week, and read plans, ratings and suggestions. Chef cannot approve a week, rate a meal, or change the family list. A recipe created without a status is **proposed** and waits in the approval queue. A plan created without a status is **proposed**. Sending `"status": "approved"` is refused.

Replace the host and key in the examples. Ids are numbers.

### Recipes

`POST /api/bot/recipes`

```json
{
  "title": "Lemon roast chicken",
  "description": "For a later Sunday.",
  "sourceKind": "own",
  "sourceLabel": "James",
  "servings": 3,
  "prepMinutes": 20,
  "cookMinutes": 80,
  "ingredients": [{ "quantity": "1.8", "unit": "kg", "item": "whole chicken" }],
  "steps": ["Heat the oven to 200°C.", "Roast until the juices run clear."],
  "tags": ["British", "Edward-friendly"],
  "edwardPlain": "Edward: chicken and roast potatoes, gravy left off.",
  "nutrition": { "kcal": 670, "protein_g": 54 },
  "imageUrls": ["https://example.com/chicken.jpg"]
}
```

`imageUrls` are fetched and stored. `sourceKind` is `url`, `tv`, `cookbook` or `own`.

`PATCH /api/bot/recipes/:id` — the same fields, all optional. Send `status` as `would_like`, `trying`, `favourite`, `dropped` or `proposed` when you want to move it.

`POST /api/bot/recipes/:id/images` — either JSON `{ "url": "https://…" }` or a multipart upload with a `file` field and an optional `credit` field. The response is `{ "id", "url" }`. The `url` is `/api/media/:id`, which needs a family session. Chef can read the bytes back from `GET /api/bot/media/:id`.

`GET /api/bot/recipes` and `GET /api/bot/recipes?q=chicken`.

### Plans

`POST /api/bot/plans`

```json
{
  "weekStart": "2026-12-28",
  "status": "proposed",
  "nutritionNotes": "Short note against the guidance for a boy of 11 to 14.",
  "edwardTweaks": ["Peas with dinner instead of leaving them off."],
  "days": [{ "dayIndex": 0, "training": "Upper body", "prepNote": "Prep Tuesday's lunch tonight." }],
  "slots": [{
    "dayIndex": 0,
    "meal": "dinner",
    "recipeId": 3,
    "title": "Sunday roast chicken",
    "notes": "Gravy on the side.",
    "kcal": 779,
    "proteinG": 54
  }, {
    "dayIndex": 0,
    "meal": "dinner",
    "title": "Chicken and roast potatoes, no gravy",
    "for": ["Edward"]
  }]
}
```

`weekStart` must be a Monday. `dayIndex` 0 is Monday and 6 is Sunday. `meal` is `breakfast`, `lunch` or `dinner`. Leave `for` out, or send `"everyone"`, for a plate the whole household shares. `for` can be one name or a list of names, email addresses or user ids (`["Edward", "Carla"]`). That plate is only for those people, and it overrides the shared plate when they look at their plan. Two shared plates for the same meal are rejected, and a person can only be named once for that meal. On an Edward week, weekday lunches are marked as school unless you set `edwardAtSchool` yourself. A plate for named people is not marked as school unless you set it. Set `carlaPreppedNightBefore` on the lunches she packed the night before. If a plan already exists for that Monday, the call returns 409. Chef cannot overwrite an approved week.

`GET /api/bot/plans` lists weeks. `GET /api/bot/plans?week=2026-12-14` and `GET /api/bot/plans/:id` return the plan, its days, slots, suggestions, Edward's list, and the shopping list. Each slot includes `audience` (`everyone` or `selected`) and `people` (`[{ "id", "name" }]`). A slot from before this change has `audience: "everyone"` and an empty `people` list.

### Ratings and suggestions

`GET /api/bot/ratings` — each row is a recipe, a person, and a score. `0` is doesn't like, `1` it's ok, `2` it's nice, `3` I love it. People who have not rated are absent, not given a made-up score.

`GET /api/bot/suggestions` and `GET /api/bot/suggestions?planId=1` — suggested changes, and whether James accepted or rejected them.

## Screenshots

<img src="docs/screenshots/menu-dark.png" alt="Daily menu in dark mode" width="300"> <img src="docs/screenshots/library-dark.png" alt="Recipe library in dark mode" width="300">

See the [full screenshot comparison and test record](docs/verification.md). Run `npm run screenshots` after building to refresh the new screenshots from an isolated local fixture.

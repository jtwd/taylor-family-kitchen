# Taylor meals

Weekly meal plans and the recipe library for James, Carla and Edward, in Devizes. It replaces the Google Doc library and the weekly picture deck.

The home screen is the current or next week, with the meal photos up front. Plans run Monday to Sunday. Edward is here every other week, including the week of 14 December 2026 and the week of 28 December 2026, and he has no weekday lunch because he eats at school. Carla's weekday lunches are marked as prepped the night before.

## Who can do what

Sign-in is an email link. There are no passwords. Only addresses on the family list can sign in, and James manages that list.

| | James (owner) | Carla (adult) | Edward (child) |
|---|---|---|---|
| See the plan and the library | yes | yes | yes |
| Rate a meal: it's ok, it's nice, I love it, or doesn't like | yes | yes | yes |
| Add and edit recipes | yes | yes | yes |
| Approve or drop a recipe proposed by Chef | yes | yes | yes |
| Suggest a change to a plan that is not yet approved | yes | yes | yes |
| Accept or refuse those suggestions | yes | | |
| Give final approval to a week | yes | | |
| Tick Edward's "will he eat this?" list, and the shopping list | yes | yes | |
| Invite people and change roles | yes | | |

These checks run on the server. Hiding a button is not the control.

A week moves from **Draft** or **Proposed** (Chef creates proposals), to **Changes suggested** when someone sends a change, then to **Approved**. Only James can approve, and only after every suggestion has been accepted or rejected. He can reopen an approved week.

## Run it locally

You need Node 22 and Postgres 16.

```bash
docker compose up -d
cp .env.example .env
```

Fill in `.env`. For a first local run, placeholder addresses are fine:

```
JAMES_EMAIL=james@example.com
CARLA_EMAIL=carla@example.com
EDWARD_EMAIL=edward@example.com
MAGIC_LINK_DEV_PREVIEW=true
```

Generate the two secrets:

```bash
openssl rand -base64 32    # BETTER_AUTH_SECRET
openssl rand -hex 32       # CHEF_API_KEY
```

Then:

```bash
npm install
npm run migrate
npm run seed
npm run dev
```

Open http://localhost:3000 and sign in with one of those addresses. With `MAGIC_LINK_DEV_PREVIEW=true` the link is shown on the sign-in page and printed in the server log. Turn that off once Resend is configured.

`npm run seed` reads `data/recipe-library-export.json` (the Google Doc export) and the week of 14 December 2026 transcribed from the picture deck. It imports 14 recipes. The only scores in the library are Nigella's orzo: James 2, Carla 2, Edward doesn't like. A dash is left unrated, including where the doc says Edward likes something but hasn't scored it. Re-running the seed refreshes the imported recipe text and will not overwrite a rating someone has since saved in the app. If the week plan is already there, it is left alone.

`npm run check:permissions` signs in as each person and checks the server refuses what they must not do.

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

Production environment variables:

| Variable | Format |
|---|---|
| `DATABASE_URL` | `postgresql://postgres.qjpjabqdhywrfdaggwxx:PASSWORD@HOST:6543/postgres?sslmode=require` — the transaction pooler URI from Project Settings → Database. User is `postgres.qjpjabqdhywrfdaggwxx`, port is `6543`, database is `postgres`, and `sslmode=require` is required. Copy `HOST` from that URI (`aws-0-eu-west-2.pooler.supabase.com` or `aws-1-…`). Percent-encode any reserved characters in the password. |
| `BETTER_AUTH_SECRET` | Output of `openssl rand -base64 32` |
| `BETTER_AUTH_URL` | `https://<project>.vercel.app` with no trailing path. Leave unset on Preview. |
| `CHEF_API_KEY` | Output of `openssl rand -hex 32` |
| `RESEND_API_KEY` | `re_…` from Resend |
| `RESEND_FROM` | `Taylor Kitchen <onboarding@resend.dev>` until a domain is verified |

`JAMES_EMAIL`, `CARLA_EMAIL` and `EDWARD_EMAIL` are not read by the running app. They belong in the SQL file, not on Vercel. Leave `MAGIC_LINK_DEV_PREVIEW` unset. The sign-in page only shows a link when that variable is exactly `true`.

Prepared statements are disabled when `DATABASE_URL` uses port 6543, which is what the transaction pooler requires. `onboarding@resend.dev` only delivers to the Resend account owner. If Resend refuses the message, the sign-in page shows Resend's reason instead of failing with an empty error. The link expires after 15 minutes.

## Recipes

Every recipe has a title, description, source (website, TV show, cookbook, or your own), servings, prep and cook time, ingredients (quantity, unit, item), steps, tags, Edward's plain version, photos, and nutrition per serving: kcal, protein, carbohydrate, sugars, fat, saturates, fibre, salt, and when known calcium, iron and vitamin D.

Three ways to add one, on **Add**:

1. **Paste a link.** The page is fetched and, when it contains a schema.org Recipe in JSON-LD, the form is filled in. You review it before it is saved. Nutrition on the page is kept. Sodium is converted to salt (salt grams = sodium grams × 2.5). Nutrients the page does not give are estimated, and the form says so.
2. **Photograph a page.** The picture is always saved. If `RECIPE_VISION_BASE_URL`, `RECIPE_VISION_API_KEY` and `RECIPE_VISION_MODEL` are set, they are sent to an OpenAI-compatible chat endpoint and the form is filled for you to check. If they are not set, you type the recipe in next to the photo.
3. **Type it in.** For your own recipes.

Library statuses are Would like to try, Trying this week, Our favourites, and Dropped. **Proposed by Chef** stays out of the library until James or Carla accepts it (it then becomes Would like to try) or drops it.

### How nutrition is estimated

There is a small table in `src/lib/nutrition.ts` of rounded typical values per 100 g for foods this family actually cooks. It is not McCance & Widdowson and it is not a lab result. Quantities are parsed from the ingredient line (ranges use the midpoint; millilitres are treated as grams). Anything that cannot be matched is skipped, and the note lists those lines. On a recipe page, **Estimate the blank nutrients** fills only the empty fields, so a figure from the library or from a website is not overwritten. The imported library itself only had calories and protein; those are stored as given, and the other nutrients are left blank until someone estimates or types them.

## Plans, Edward, and the shopping list

The shopping list adds up the ingredients of each recipe on the plan once. A leftover lunch does not add the recipe a second time. Breakfasts that are not saved as recipes are not on that list. The Asda order from the 14 December deck, including the prices in pounds, is kept under the list.

On an Edward week the plan can carry **Changes for Edward — will he eat these?** James and Carla tick each one as accepted or refused. The week of 14 December also has a short comparison with UK guidance for a boy of 11 to 14 (PHE Government Dietary Recommendations 2016, plus the NHS vitamin D supplement from October to March). The deck's own figures are behind "Figures from the deck".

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
    "notes": "Edward: no gravy.",
    "kcal": 779,
    "proteinG": 54
  }]
}
```

`weekStart` must be a Monday. `dayIndex` 0 is Monday and 6 is Sunday. `meal` is `breakfast`, `lunch` or `dinner`. On an Edward week, weekday lunches are marked as school unless you set `edwardAtSchool` yourself. Set `carlaPreppedNightBefore` on the lunches she packed the night before. If a plan already exists for that Monday, the call returns 409. Chef cannot overwrite an approved week.

`GET /api/bot/plans` lists weeks. `GET /api/bot/plans?week=2026-12-14` and `GET /api/bot/plans/:id` return the plan, its days, slots, suggestions, Edward's list, and the shopping list.

### Ratings and suggestions

`GET /api/bot/ratings` — each row is a recipe, a person, and a score. `0` is doesn't like, `1` it's ok, `2` it's nice, `3` I love it. People who have not rated are absent, not given a made-up score.

`GET /api/bot/suggestions` and `GET /api/bot/suggestions?planId=1` — suggested changes, and whether James accepted or rejected them.

## Screenshots

Taken at a phone width, signed in as James.

![This week's plan](docs/screenshots/home-plan.png)

![A recipe](docs/screenshots/recipe.png)

![Adding a recipe](docs/screenshots/add-recipe.png)

![The form, after choosing to type a recipe in](docs/screenshots/add-recipe-form.png)

![Recipes waiting for James or Carla](docs/screenshots/approval-queue.png)

-- Taylor family meals.
-- The Next.js server is the only client. It connects as the table owner.
-- Row level security is enabled with no policies, so the Supabase Data API
-- (anon / authenticated) sees nothing even if those roles are later granted
-- access. Table owners bypass RLS unless it is forced; do not force it,
-- or the server connection will be denied. Do not put the database password
-- or the service role key in the browser.

create table if not exists "user" (
  id text primary key,
  name text not null,
  email text not null unique,
  email_verified boolean not null default false,
  image text,
  role text not null default 'child' check (role in ('owner', 'adult', 'child')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists session (
  id text primary key,
  expires_at timestamptz not null,
  token text not null unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ip_address text,
  user_agent text,
  user_id text not null references "user" (id) on delete cascade
);
create index if not exists session_user_id_idx on session (user_id);

create table if not exists account (
  id text primary key,
  account_id text not null,
  provider_id text not null,
  user_id text not null references "user" (id) on delete cascade,
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  password text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists account_user_id_idx on account (user_id);

create table if not exists verification (
  id text primary key,
  identifier text not null,
  value text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists verification_identifier_idx on verification (identifier);

create table if not exists rate_limit (
  id text primary key,
  key text not null unique,
  count integer not null,
  last_request bigint not null
);

create table if not exists allowlist (
  email text primary key,
  name text not null,
  role text not null check (role in ('owner', 'adult', 'child')),
  created_at timestamptz not null default now()
);

create table if not exists sign_in_links (
  id bigint generated always as identity primary key,
  email text not null,
  url text not null,
  created_at timestamptz not null default now()
);
create index if not exists sign_in_links_email_idx on sign_in_links (email, created_at desc);

create table if not exists media (
  id bigint generated always as identity primary key,
  mime text not null,
  bytes bytea not null,
  created_at timestamptz not null default now()
);

create table if not exists recipes (
  id bigint generated always as identity primary key,
  slug text not null unique,
  title text not null,
  description text,
  source_kind text check (source_kind in ('url', 'tv', 'cookbook', 'own')),
  source_label text,
  source_url text,
  servings integer,
  servings_label text,
  prep_minutes integer,
  cook_minutes integer,
  ingredients jsonb not null default '[]'::jsonb,
  steps jsonb not null default '[]'::jsonb,
  tags text[] not null default '{}',
  edward_plain text,
  unscored_note text,
  notes text,
  nutrition jsonb,
  nutrition_source text,
  nutrition_label text,
  status text not null check (status in ('would_like', 'trying', 'favourite', 'dropped', 'proposed')),
  from_library boolean not null default false,
  proposed_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists recipes_status_idx on recipes (status);

create table if not exists recipe_images (
  id bigint generated always as identity primary key,
  recipe_id bigint not null references recipes (id) on delete cascade,
  media_id bigint not null references media (id) on delete cascade,
  alt text,
  credit text,
  position integer not null default 0
);
create index if not exists recipe_images_recipe_id_idx on recipe_images (recipe_id);
create index if not exists recipe_images_media_id_idx on recipe_images (media_id);

create table if not exists ratings (
  recipe_id bigint not null references recipes (id) on delete cascade,
  user_id text not null references "user" (id) on delete cascade,
  score smallint not null check (score between 0 and 3),
  origin text not null default 'member' check (origin in ('library', 'member')),
  updated_at timestamptz not null default now(),
  primary key (recipe_id, user_id)
);
create index if not exists ratings_user_id_idx on ratings (user_id);

create table if not exists meal_plans (
  id bigint generated always as identity primary key,
  week_start date not null unique,
  status text not null check (status in ('draft', 'proposed', 'changes_suggested', 'approved')),
  edward_week boolean not null,
  nutrition_notes text,
  deck_figures text,
  shop_note text,
  hero_media_id bigint references media (id) on delete set null,
  hero_credit text,
  created_by text,
  approved_by text references "user" (id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (extract(isodow from week_start) = 1)
);
create index if not exists meal_plans_approved_by_idx on meal_plans (approved_by);
create index if not exists meal_plans_hero_media_id_idx on meal_plans (hero_media_id);

create table if not exists plan_days (
  id bigint generated always as identity primary key,
  plan_id bigint not null references meal_plans (id) on delete cascade,
  day_index smallint not null check (day_index between 0 and 6),
  training text,
  prep_note text,
  james_kcal integer,
  james_protein_g integer,
  james_fat_g integer,
  james_carbs_g integer,
  james_fibre_g integer,
  unique (plan_id, day_index)
);

create table if not exists meal_slots (
  id bigint generated always as identity primary key,
  plan_id bigint not null references meal_plans (id) on delete cascade,
  day_index smallint not null check (day_index between 0 and 6),
  meal text not null check (meal in ('breakfast', 'lunch', 'dinner')),
  recipe_id bigint references recipes (id) on delete set null,
  title text,
  notes text,
  kcal integer,
  protein_g integer,
  minutes smallint,
  edward_at_school boolean not null default false,
  carla_prepped_night_before boolean not null default false,
  media_id bigint references media (id) on delete set null,
  photo_credit text,
  unique (plan_id, day_index, meal)
);
create index if not exists meal_slots_recipe_id_idx on meal_slots (recipe_id);
create index if not exists meal_slots_media_id_idx on meal_slots (media_id);

create table if not exists plan_suggestions (
  id bigint generated always as identity primary key,
  plan_id bigint not null references meal_plans (id) on delete cascade,
  slot_id bigint references meal_slots (id) on delete set null,
  author_id text not null references "user" (id),
  body text not null,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  resolved_by text references "user" (id),
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists plan_suggestions_plan_id_idx on plan_suggestions (plan_id);
create index if not exists plan_suggestions_author_id_idx on plan_suggestions (author_id);
create index if not exists plan_suggestions_slot_id_idx on plan_suggestions (slot_id);
create index if not exists plan_suggestions_resolved_by_idx on plan_suggestions (resolved_by);

create table if not exists edward_tweaks (
  id bigint generated always as identity primary key,
  plan_id bigint not null references meal_plans (id) on delete cascade,
  body text not null,
  decision text not null default 'pending' check (decision in ('pending', 'accepted', 'refused')),
  decided_by text references "user" (id),
  decided_at timestamptz,
  position integer not null default 0
);
create index if not exists edward_tweaks_plan_id_idx on edward_tweaks (plan_id);
create index if not exists edward_tweaks_decided_by_idx on edward_tweaks (decided_by);

create table if not exists grocery_checks (
  plan_id bigint not null references meal_plans (id) on delete cascade,
  item_key text not null,
  checked boolean not null default true,
  primary key (plan_id, item_key)
);

-- Deny the Data API. The server connects as the owner and bypasses RLS.
do $$
declare
  t text;
begin
  for t in
    select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on table %I from public', t);
  end loop;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on all tables in schema public from anon';
    execute 'revoke all on all sequences in schema public from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on all tables in schema public from authenticated';
    execute 'revoke all on all sequences in schema public from authenticated';
  end if;
end $$;

revoke all on all sequences in schema public from public;

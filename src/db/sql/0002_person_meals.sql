-- Per-person meals and daily nutrition goals.
-- Apply this file in the Supabase SQL editor (or any Postgres 15+ session)
-- after the original schema. It is safe to run more than once.
--
-- Existing meal_slots rows, including the 18 entries on plan 1 (w/c 14 Dec 2026),
-- stay as shared plates: audience defaults to 'everyone' and no one is listed
-- in meal_slot_people. A later 'selected' plate for the same day and meal
-- overrides the shared plate for the people named on it.

alter table meal_slots add column if not exists audience text not null default 'everyone';

do $$
begin
  alter table meal_slots
    add constraint meal_slots_audience_check check (audience in ('everyone', 'selected'));
exception
  when duplicate_object then null;
end $$;

-- The original unique (plan_id, day_index, meal) allowed one plate only.
alter table meal_slots drop constraint if exists meal_slots_plan_id_day_index_meal_key;
drop index if exists meal_slots_plan_day_meal_idx;

create unique index if not exists meal_slots_shared_meal_idx
  on meal_slots (plan_id, day_index, meal)
  where audience = 'everyone';

create table if not exists meal_slot_people (
  slot_id bigint not null references meal_slots (id) on delete cascade,
  user_id text not null references "user" (id) on delete cascade,
  primary key (slot_id, user_id)
);
create index if not exists meal_slot_people_user_id_idx on meal_slot_people (user_id);

create or replace function meal_slot_people_one_plate()
returns trigger
language plpgsql
as $$
declare
  parent meal_slots%rowtype;
begin
  select * into parent from meal_slots where id = new.slot_id;
  if parent.audience is distinct from 'selected' then
    raise exception 'A shared meal does not list people';
  end if;
  if exists (
    select 1
    from meal_slot_people assigned
    join meal_slots other on other.id = assigned.slot_id
    where assigned.user_id = new.user_id
      and other.plan_id = parent.plan_id
      and other.day_index = parent.day_index
      and other.meal = parent.meal
      and other.id <> parent.id
  ) then
    raise exception 'That person already has this meal';
  end if;
  return new;
end;
$$;

drop trigger if exists meal_slot_people_one_plate on meal_slot_people;
create trigger meal_slot_people_one_plate
  before insert or update on meal_slot_people
  for each row execute function meal_slot_people_one_plate();

-- Daily goals. Bounds are target (about, within 10%), min (at least) or max (up to).
-- Inserts match the first name and do not overwrite a goal the owner has edited.
-- Figures are cited in src/lib/goals.ts.
create table if not exists nutrition_goals (
  user_id text primary key references "user" (id) on delete cascade,
  kcal double precision,
  kcal_bound text not null default 'target' check (kcal_bound in ('target', 'min', 'max')),
  protein_g double precision,
  protein_bound text not null default 'min' check (protein_bound in ('target', 'min', 'max')),
  carbs_g double precision,
  carbs_bound text not null default 'min' check (carbs_bound in ('target', 'min', 'max')),
  fat_g double precision,
  fat_bound text not null default 'max' check (fat_bound in ('target', 'min', 'max')),
  fibre_g double precision,
  fibre_bound text not null default 'min' check (fibre_bound in ('target', 'min', 'max')),
  sugars_g double precision,
  sugars_bound text not null default 'max' check (sugars_bound in ('target', 'min', 'max')),
  sugars_label text not null default 'Sugars',
  salt_g double precision,
  salt_bound text not null default 'max' check (salt_bound in ('target', 'min', 'max')),
  source_note text not null,
  updated_at timestamptz not null default now()
);

-- James's training plan: 2,300 kcal, 160 g protein, 70 g fat, 255 g carbohydrate, at least 30 g fibre.
insert into nutrition_goals (
  user_id, kcal, kcal_bound, protein_g, protein_bound, carbs_g, carbs_bound,
  fat_g, fat_bound, fibre_g, fibre_bound, sugars_g, sugars_bound, sugars_label,
  salt_g, salt_bound, source_note
)
select id, 2300, 'target', 160, 'target', 255, 'target', 70, 'target', 30, 'min',
  null, 'max', 'Sugars', null, 'max', 'James’s training plan.'
from "user"
where lower(split_part(btrim(name), ' ', 1)) = 'james'
on conflict (user_id) do nothing;

-- Carla: UK Reference Intakes for an average adult woman (NHS; retained Regulation
-- (EU) No 1169/2011 Annex XIII): 2,000 kcal, 50 g protein, at least 260 g carbohydrate,
-- less than 70 g fat, 90 g total sugars, less than 6 g salt.
-- Fibre 30 g is the adult figure from SACN Carbohydrates and Health (2015), not the labelling RI.
insert into nutrition_goals (
  user_id, kcal, kcal_bound, protein_g, protein_bound, carbs_g, carbs_bound,
  fat_g, fat_bound, fibre_g, fibre_bound, sugars_g, sugars_bound, sugars_label,
  salt_g, salt_bound, source_note
)
select id, 2000, 'target', 50, 'min', 260, 'min', 70, 'max', 30, 'min',
  90, 'max', 'Sugars', 6, 'max',
  'UK Reference Intakes for an average adult woman. Fibre is the adult SACN recommendation.'
from "user"
where lower(split_part(btrim(name), ' ', 1)) = 'carla'
on conflict (user_id) do nothing;

-- Edward: PHE Government Dietary Recommendations (2016), Table 1, males 11–14.
-- 2,500 kcal, 42.1 g protein, at least 333 g carbohydrate, less than 97 g fat,
-- 25 g fibre, less than 33 g free sugars, less than 6 g salt.
-- Sources for each figure are in src/lib/goals.ts (SACN 2011, COMA 1991, SACN 2015, SACN 2003).
insert into nutrition_goals (
  user_id, kcal, kcal_bound, protein_g, protein_bound, carbs_g, carbs_bound,
  fat_g, fat_bound, fibre_g, fibre_bound, sugars_g, sugars_bound, sugars_label,
  salt_g, salt_bound, source_note
)
select id, 2500, 'target', 42.1, 'min', 333, 'min', 97, 'max', 25, 'min',
  33, 'max', 'Free sugars', 6, 'max',
  'UK government dietary recommendations for a boy aged 11–14 (PHE 2016).'
from "user"
where lower(split_part(btrim(name), ' ', 1)) = 'edward'
on conflict (user_id) do nothing;

-- Deny the Data API, matching the original tables.
do $$
declare
  t text;
begin
  foreach t in array array['meal_slot_people', 'nutrition_goals']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on table %I from public', t);
  end loop;
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on table meal_slot_people, nutrition_goals from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on table meal_slot_people, nutrition_goals from authenticated';
  end if;
end $$;

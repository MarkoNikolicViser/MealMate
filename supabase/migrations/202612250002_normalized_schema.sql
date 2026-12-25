-- Normalize recipe ingredients/tags and add household-scoped planning, cooking history,
-- and shopping-list entities. This migration upgrades the original MVP schema without
-- discarding existing recipes, planner entries, or shopping items.

create extension if not exists pgcrypto;

-- Make the default household discoverable by a stable database flag, not an application UUID.
alter table public.households
  add column if not exists is_default boolean not null default false,
  add column if not exists updated_at timestamptz not null default now();

insert into public.households (id, name)
values ('00000000-0000-4000-8000-000000000001', 'Our home')
on conflict (id) do nothing;

update public.households
set is_default = (id = '00000000-0000-4000-8000-000000000001');

create unique index if not exists households_one_default_idx
  on public.households (is_default) where is_default;

create unique index if not exists meals_id_household_id_key
  on public.meals (id, household_id);

create table if not exists public.meal_ingredients (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  meal_id uuid not null,
  name text not null check (char_length(trim(name)) between 1 and 160),
  quantity numeric(12, 4) check (quantity is null or quantity >= 0),
  unit text,
  category text,
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint meal_ingredients_meal_household_fk
    foreign key (meal_id, household_id) references public.meals(id, household_id) on delete cascade
);

create table if not exists public.meal_tags (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  meal_id uuid not null,
  tag text not null check (char_length(trim(tag)) between 1 and 32),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint meal_tags_meal_household_fk
    foreign key (meal_id, household_id) references public.meals(id, household_id) on delete cascade,
  constraint meal_tags_unique_per_meal unique (household_id, meal_id, tag)
);

-- Preserve the old JSON ingredient and text[] tag data during normalization.
insert into public.meal_ingredients (household_id, meal_id, name, quantity, unit, category, position)
select
  m.household_id,
  m.id,
  nullif(trim(item.value ->> 'name'), ''),
  case
    when nullif(trim(item.value ->> 'amount'), '') ~ '^\s*[0-9]+(\.[0-9]+)?\s*'
      then (regexp_match(trim(item.value ->> 'amount'), '^([0-9]+(\.[0-9]+)?)'))[1]::numeric
    else null
  end,
  case
    when nullif(trim(item.value ->> 'amount'), '') ~ '^\s*[0-9]+(\.[0-9]+)?\s*'
      then nullif(trim(regexp_replace(trim(item.value ->> 'amount'), '^[0-9]+(\.[0-9]+)?\s*', '')), '')
    else nullif(trim(item.value ->> 'amount'), '')
  end,
  nullif(trim(item.value ->> 'category'), ''),
  (item.ordinality - 1)::integer
from public.meals m
cross join lateral jsonb_array_elements(coalesce(m.ingredients, '[]'::jsonb)) with ordinality as item(value, ordinality)
where nullif(trim(item.value ->> 'name'), '') is not null
  and not exists (
    select 1 from public.meal_ingredients existing
    where existing.household_id = m.household_id
      and existing.meal_id = m.id
      and existing.position = (item.ordinality - 1)::integer
  );

insert into public.meal_tags (household_id, meal_id, tag)
select m.household_id, m.id, trim(tag.value)
from public.meals m
cross join lateral unnest(coalesce(m.tags, '{}'::text[])) as tag(value)
where char_length(trim(tag.value)) between 1 and 32
on conflict (household_id, meal_id, tag) do nothing;

create index if not exists meal_ingredients_meal_position_idx
  on public.meal_ingredients (household_id, meal_id, position);
create index if not exists meal_ingredients_household_name_idx
  on public.meal_ingredients (household_id, lower(name));
create index if not exists meal_tags_household_tag_idx
  on public.meal_tags (household_id, tag);

create table if not exists public.weekly_plans (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  week_start date not null check (extract(isodow from week_start) = 1),
  name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint weekly_plans_household_week_unique unique (household_id, week_start),
  constraint weekly_plans_id_household_unique unique (id, household_id)
);

insert into public.weekly_plans (household_id, week_start)
select distinct p.household_id, date_trunc('week', p.planned_date)::date
from public.planned_meals p
on conflict (household_id, week_start) do nothing;

alter table public.planned_meals
  add column if not exists weekly_plan_id uuid,
  add column if not exists updated_at timestamptz not null default now();

update public.planned_meals p
set weekly_plan_id = w.id
from public.weekly_plans w
where w.household_id = p.household_id
  and w.week_start = date_trunc('week', p.planned_date)::date
  and p.weekly_plan_id is null;

alter table public.planned_meals alter column weekly_plan_id set not null;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'planned_meals_weekly_plan_household_fk') THEN
    ALTER TABLE public.planned_meals
      ADD CONSTRAINT planned_meals_weekly_plan_household_fk
      FOREIGN KEY (weekly_plan_id, household_id)
      REFERENCES public.weekly_plans(id, household_id) ON DELETE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'planned_meals_meal_household_fk') THEN
    ALTER TABLE public.planned_meals
      ADD CONSTRAINT planned_meals_meal_household_fk
      FOREIGN KEY (meal_id, household_id)
      REFERENCES public.meals(id, household_id) ON DELETE CASCADE;
  END IF;
END $$;

create index if not exists weekly_plans_household_week_idx
  on public.weekly_plans (household_id, week_start desc);
create index if not exists planned_meals_weekly_plan_idx
  on public.planned_meals (household_id, weekly_plan_id);
create unique index if not exists planned_meals_id_household_id_key
  on public.planned_meals (id, household_id);
create unique index if not exists meal_ingredients_id_household_id_key
  on public.meal_ingredients (id, household_id);

create table if not exists public.cooking_history (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  meal_id uuid,
  cooked_on date not null default current_date,
  slot text check (slot is null or slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  meal_snapshot jsonb not null default '{}'::jsonb check (jsonb_typeof(meal_snapshot) = 'object'),
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint cooking_history_meal_household_fk
    foreign key (meal_id, household_id) references public.meals(id, household_id) on delete set null (meal_id)
);

create index if not exists cooking_history_household_cooked_on_idx
  on public.cooking_history (household_id, cooked_on desc);
create index if not exists cooking_history_meal_idx
  on public.cooking_history (household_id, meal_id) where meal_id is not null;

create or replace function public.snapshot_cooking_history_meal()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  recipe_snapshot jsonb;
begin
  if new.meal_id is not null then
    select to_jsonb(m) || jsonb_build_object(
      'ingredients', coalesce((
        select jsonb_agg(jsonb_build_object(
          'name', i.name, 'quantity', i.quantity, 'unit', i.unit, 'category', i.category
        ) order by i.position)
        from public.meal_ingredients i
        where i.meal_id = m.id and i.household_id = m.household_id
      ), '[]'::jsonb),
      'tags', coalesce((
        select jsonb_agg(t.tag order by t.tag)
        from public.meal_tags t
        where t.meal_id = m.id and t.household_id = m.household_id
      ), '[]'::jsonb)
    ) into recipe_snapshot
    from public.meals m
    where m.id = new.meal_id and m.household_id = new.household_id;

    if not found then
      raise exception 'Meal not found in this household.' using errcode = 'P0002';
    end if;
    new.meal_snapshot := recipe_snapshot;
  end if;
  return new;
end;
$$;

drop trigger if exists cooking_history_snapshot_meal on public.cooking_history;
create trigger cooking_history_snapshot_meal
before insert or update of meal_id on public.cooking_history
for each row execute function public.snapshot_cooking_history_meal();

create table if not exists public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  weekly_plan_id uuid,
  week_start date not null check (extract(isodow from week_start) = 1),
  name text not null default 'Weekly shopping list',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shopping_lists_household_week_unique unique (household_id, week_start),
  constraint shopping_lists_id_household_unique unique (id, household_id),
  constraint shopping_lists_weekly_plan_fk
    foreign key (weekly_plan_id, household_id)
    references public.weekly_plans(id, household_id) on delete set null (weekly_plan_id)
);

create table if not exists public.shopping_list_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  shopping_list_id uuid not null,
  planned_meal_id uuid,
  meal_ingredient_id uuid,
  item_name text not null check (char_length(trim(item_name)) between 1 and 160),
  quantity numeric(12, 4) check (quantity is null or quantity >= 0),
  unit text,
  category text not null default 'Other',
  checked boolean not null default false,
  is_custom boolean not null default false,
  removed boolean not null default false,
  source_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shopping_list_items_list_household_fk
    foreign key (shopping_list_id, household_id) references public.shopping_lists(id, household_id) on delete cascade,
  constraint shopping_list_items_planned_meal_fk
    foreign key (planned_meal_id, household_id) references public.planned_meals(id, household_id) on delete set null (planned_meal_id),
  constraint shopping_list_items_ingredient_household_fk
    foreign key (meal_ingredient_id, household_id) references public.meal_ingredients(id, household_id) on delete set null (meal_ingredient_id),
  constraint shopping_list_items_unique_source unique (shopping_list_id, source_key)
);

create index if not exists shopping_lists_household_week_idx
  on public.shopping_lists (household_id, week_start desc);
create index if not exists shopping_list_items_list_category_idx
  on public.shopping_list_items (household_id, shopping_list_id, category, item_name);
create index if not exists shopping_list_items_planned_meal_idx
  on public.shopping_list_items (planned_meal_id) where planned_meal_id is not null;

-- Move existing shared list rows into the current week's normalized list before dropping the old table.
insert into public.shopping_lists (household_id, week_start, name)
select h.id, date_trunc('week', current_date)::date, 'Weekly shopping list'
from public.households h
on conflict (household_id, week_start) do nothing;

insert into public.shopping_list_items (
  household_id, shopping_list_id, item_name, quantity, unit, category,
  checked, is_custom, removed, source_key, created_at
)
select
  old.household_id,
  lists.id,
  old.item_name,
  null,
  old.amount,
  old.category,
  old.checked,
  old.custom,
  old.removed,
  old.source_key,
  old.created_at
from public.shopping_items old
join public.shopping_lists lists
  on lists.household_id = old.household_id
 and lists.week_start = date_trunc('week', current_date)::date
on conflict (shopping_list_id, source_key) do nothing;

drop table public.shopping_items;
alter table public.meals drop column ingredients;
alter table public.meals drop column tags;

-- All mutable rows get a database-maintained updated_at timestamp.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'households', 'meals', 'meal_ingredients', 'meal_tags', 'weekly_plans',
    'planned_meals', 'cooking_history', 'shopping_lists', 'shopping_list_items'
  ] LOOP
    EXECUTE format('drop trigger if exists %I on public.%I', table_name || '_set_updated_at', table_name);
    EXECUTE format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', table_name || '_set_updated_at', table_name);
  END LOOP;
END $$;

alter table public.households enable row level security;
alter table public.meals enable row level security;
alter table public.meal_ingredients enable row level security;
alter table public.meal_tags enable row level security;
alter table public.weekly_plans enable row level security;
alter table public.planned_meals enable row level security;
alter table public.cooking_history enable row level security;
alter table public.shopping_lists enable row level security;
alter table public.shopping_list_items enable row level security;

revoke all on public.households, public.meals, public.meal_ingredients, public.meal_tags,
  public.weekly_plans, public.planned_meals, public.cooking_history,
  public.shopping_lists, public.shopping_list_items from public, anon, authenticated;
grant all on public.households, public.meals, public.meal_ingredients, public.meal_tags,
  public.weekly_plans, public.planned_meals, public.cooking_history,
  public.shopping_lists, public.shopping_list_items to service_role;

-- Save a recipe and its normalized child rows atomically from trusted server code.
create or replace function public.save_meal(
  p_household_id uuid,
  p_meal_id uuid,
  p_meal jsonb,
  p_ingredients jsonb,
  p_tags text[]
)
returns uuid
language plpgsql
set search_path = public
as $$
declare
  saved_meal_id uuid;
  ingredient jsonb;
  ingredient_position integer := 0;
begin
  if p_meal_id is null then
    insert into public.meals (
      household_id, name, description, category, prep_time, difficulty,
      instructions, notes, image_url
    ) values (
      p_household_id,
      p_meal ->> 'name',
      nullif(p_meal ->> 'description', ''),
      p_meal ->> 'category',
      nullif(p_meal ->> 'prep_time', '')::integer,
      coalesce(nullif(p_meal ->> 'difficulty', ''), 'easy'),
      nullif(p_meal ->> 'instructions', ''),
      nullif(p_meal ->> 'notes', ''),
      nullif(p_meal ->> 'image_url', '')
    ) returning id into saved_meal_id;
  else
    update public.meals set
      name = p_meal ->> 'name',
      description = nullif(p_meal ->> 'description', ''),
      category = p_meal ->> 'category',
      prep_time = nullif(p_meal ->> 'prep_time', '')::integer,
      difficulty = coalesce(nullif(p_meal ->> 'difficulty', ''), 'easy'),
      instructions = nullif(p_meal ->> 'instructions', ''),
      notes = nullif(p_meal ->> 'notes', ''),
      image_url = nullif(p_meal ->> 'image_url', '')
    where id = p_meal_id and household_id = p_household_id
    returning id into saved_meal_id;
    if saved_meal_id is null then
      raise exception 'Meal not found in this household.' using errcode = 'P0002';
    end if;
  end if;

  delete from public.meal_ingredients
  where household_id = p_household_id and meal_id = saved_meal_id;
  for ingredient in select value from jsonb_array_elements(coalesce(p_ingredients, '[]'::jsonb)) loop
    insert into public.meal_ingredients (
      household_id, meal_id, name, quantity, unit, category, position
    ) values (
      p_household_id,
      saved_meal_id,
      ingredient ->> 'name',
      nullif(ingredient ->> 'quantity', '')::numeric,
      nullif(ingredient ->> 'unit', ''),
      nullif(ingredient ->> 'category', ''),
      ingredient_position
    );
    ingredient_position := ingredient_position + 1;
  end loop;

  delete from public.meal_tags
  where household_id = p_household_id and meal_id = saved_meal_id;
  insert into public.meal_tags (household_id, meal_id, tag)
  select p_household_id, saved_meal_id, distinct_tag
  from (select distinct trim(tag_value) as distinct_tag from unnest(coalesce(p_tags, '{}'::text[])) as tags(tag_value)) tags
  where char_length(distinct_tag) between 1 and 32;

  return saved_meal_id;
end;
$$;

revoke all on function public.save_meal(uuid, uuid, jsonb, jsonb, text[]) from public, anon, authenticated;
grant execute on function public.save_meal(uuid, uuid, jsonb, jsonb, text[]) to service_role;
revoke all on function public.snapshot_cooking_history_meal() from public, anon, authenticated;
grant execute on function public.snapshot_cooking_history_meal() to service_role;

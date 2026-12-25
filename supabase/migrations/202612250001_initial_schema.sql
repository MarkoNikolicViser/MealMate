-- MealMate initial schema. Run this in the Supabase SQL editor or with Supabase CLI.
-- No anon/authenticated policies are defined: all application traffic is mediated by
-- authenticated Next.js server routes using the server-only service-role key.

create extension if not exists pgcrypto;

create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.meals (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  description text,
  category text not null check (category in ('breakfast', 'lunch', 'dinner', 'snack')),
  prep_time integer check (prep_time is null or prep_time between 0 and 1440),
  difficulty text not null default 'easy' check (difficulty in ('easy', 'medium', 'hard')),
  ingredients jsonb not null default '[]'::jsonb check (jsonb_typeof(ingredients) = 'array'),
  instructions text,
  notes text,
  image_url text,
  tags text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.planned_meals (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  meal_id uuid not null references public.meals(id) on delete cascade,
  planned_date date not null,
  slot text not null check (slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  created_at timestamptz not null default now(),
  unique (household_id, planned_date, slot)
);

create table if not exists public.shopping_items (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  item_name text not null check (char_length(trim(item_name)) between 1 and 160),
  amount text,
  category text not null default 'Other',
  checked boolean not null default false,
  custom boolean not null default false,
  removed boolean not null default false,
  source_key text,
  created_at timestamptz not null default now(),
  unique (household_id, source_key)
);

create index if not exists meals_household_category_idx on public.meals (household_id, category);
create index if not exists meals_household_updated_idx on public.meals (household_id, updated_at desc);
create index if not exists planned_meals_household_date_idx on public.planned_meals (household_id, planned_date);
create index if not exists shopping_items_household_idx on public.shopping_items (household_id, category);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists meals_set_updated_at on public.meals;
create trigger meals_set_updated_at
before update on public.meals
for each row execute function public.set_updated_at();

alter table public.households enable row level security;
alter table public.meals enable row level security;
alter table public.planned_meals enable row level security;
alter table public.shopping_items enable row level security;

-- Make the MVP's shared household deterministic and safe to re-run.
insert into public.households (id, name)
values ('00000000-0000-4000-8000-000000000001', 'Our home')
on conflict (id) do nothing;

revoke all on public.households, public.meals, public.planned_meals, public.shopping_items from public, anon, authenticated;
grant all on public.households, public.meals, public.planned_meals, public.shopping_items to service_role;

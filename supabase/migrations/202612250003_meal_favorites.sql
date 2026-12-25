-- Favorite state is household-scoped on each recipe; no separate user identity is needed for the shared-kitchen MVP.
alter table public.meals
  add column if not exists is_favorite boolean not null default false;

create index if not exists meals_household_favorites_idx
  on public.meals (household_id, name)
  where is_favorite;

alter table public.meals enable row level security;
revoke all on public.meals from public, anon, authenticated;
grant all on public.meals to service_role;

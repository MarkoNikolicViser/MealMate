-- Idempotent default household seed. UUID lives only in database scripts;
-- application code discovers the default by households.is_default.
insert into public.households (id, name, is_default)
values ('00000000-0000-4000-8000-000000000001', 'Our home', true)
on conflict (id) do update
set name = excluded.name,
    is_default = true;

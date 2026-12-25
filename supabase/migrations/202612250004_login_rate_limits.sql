-- Persistent per-client throttling for the public shared-password endpoint.
-- Store only a keyed digest of a trusted proxy's client address, never the raw IP.
create table if not exists public.app_login_rate_limits (
  client_key_hash text primary key check (client_key_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null,
  attempts integer not null default 0 check (attempts >= 0),
  locked_until timestamptz,
  updated_at timestamptz not null default now()
);

create index if not exists app_login_rate_limits_updated_idx
  on public.app_login_rate_limits (updated_at);

alter table public.app_login_rate_limits enable row level security;
revoke all on public.app_login_rate_limits from public, anon, authenticated;
grant all on public.app_login_rate_limits to service_role;

create or replace function public.consume_app_login_attempt(
  p_client_key_hash text,
  p_max_attempts integer default 10,
  p_window_seconds integer default 900
)
returns boolean
language plpgsql
set search_path = public
as $$
declare
  request_time timestamptz := clock_timestamp();
  current_attempts integer;
  current_lock timestamptz;
begin
  if p_client_key_hash !~ '^[0-9a-f]{64}$' or p_max_attempts < 1 or p_max_attempts > 100 or p_window_seconds < 30 or p_window_seconds > 86400 then
    raise exception 'Invalid login rate-limit parameters.' using errcode = '22023';
  end if;

  insert into public.app_login_rate_limits as current_row (
    client_key_hash, window_started_at, attempts, locked_until, updated_at
  ) values (
    p_client_key_hash, request_time, 1, null, request_time
  )
  on conflict (client_key_hash) do update set
    window_started_at = case
      when (current_row.locked_until is not null and current_row.locked_until <= request_time)
        or current_row.window_started_at <= request_time - make_interval(secs => p_window_seconds)
        then request_time
      else current_row.window_started_at
    end,
    attempts = case
      when (current_row.locked_until is not null and current_row.locked_until <= request_time)
        or current_row.window_started_at <= request_time - make_interval(secs => p_window_seconds)
        then 1
      else current_row.attempts + 1
    end,
    locked_until = case
      when current_row.locked_until is not null and current_row.locked_until > request_time
        then current_row.locked_until
      when current_row.locked_until is not null and current_row.locked_until <= request_time
        then null
      when current_row.window_started_at <= request_time - make_interval(secs => p_window_seconds)
        then null
      when current_row.attempts + 1 > p_max_attempts
        then request_time + make_interval(secs => p_window_seconds)
      else null
    end,
    updated_at = request_time
  returning attempts, locked_until into current_attempts, current_lock;

  -- Opportunistically prune inactive digests; the table never retains a raw address.
  if random() < 0.01 then
    delete from public.app_login_rate_limits
    where updated_at < request_time - interval '1 day';
  end if;

  return current_attempts <= p_max_attempts and (current_lock is null or current_lock <= request_time);
end;
$$;

create or replace function public.clear_app_login_attempts(p_client_key_hash text)
returns void
language sql
set search_path = public
as $$
  delete from public.app_login_rate_limits where client_key_hash = p_client_key_hash;
$$;

revoke all on function public.consume_app_login_attempt(text, integer, integer) from public, anon, authenticated;
revoke all on function public.clear_app_login_attempts(text) from public, anon, authenticated;
grant execute on function public.consume_app_login_attempt(text, integer, integer) to service_role;
grant execute on function public.clear_app_login_attempts(text) to service_role;

-- Baseline: the schema that already exists in production (project ubmphraqynrxcxmvgwab).
-- Written by hand from read-only probes of prod's REST API (column types from cast errors,
-- add_beers' signature from PostgREST, permissions from 42501 responses), because
-- `supabase db pull` needs the DB password. Do NOT run this against prod: mark it applied with
--   npx supabase migration repair --status applied 20261128000000
-- The real add_beers body in prod could not be read; this one is the atomic version.

create table if not exists public.beer_counter (
  id smallint primary key,
  total bigint not null default 0,
  updated_at timestamptz not null default now()
);

insert into public.beer_counter (id, total) values (1, 0) on conflict (id) do nothing;

alter table public.beer_counter enable row level security;
create policy "Anyone can read the counter" on public.beer_counter for select to anon, authenticated using (true);
revoke insert, update, delete, truncate on public.beer_counter from anon, authenticated;

create or replace function public.add_beers(p_amount bigint)
returns bigint
language sql
security definer
set search_path = ''
as $$
  update public.beer_counter
  set total = total + p_amount, updated_at = now()
  where id = 1
  returning total;
$$;

revoke execute on function public.add_beers(bigint) from public, anon, authenticated;
grant execute on function public.add_beers(bigint) to service_role;

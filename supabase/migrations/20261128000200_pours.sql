-- One row per completed pour, so the leaderboard can count them per person.
-- beer_counter stays the shared total: it already holds the legacy, unattributed beers.
create table public.pours (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  client_pour_id uuid not null unique, -- the client's idempotency key, so a retried pour counts once
  created_at timestamptz not null default now()
);
create index pours_user_id_created_at on public.pours (user_id, created_at desc);

alter table public.pours enable row level security;
create policy "Read your own pours" on public.pours for select to authenticated using (user_id = auth.uid());
revoke all on public.pours from anon, authenticated;
grant select on public.pours to authenticated;

-- The only way to add a beer. Returns the new shared total and the caller's own count.
create function public.record_pour(p_client_pour_id uuid)
returns table (total bigint, mine integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Sign in before pouring' using errcode = '42501';
  end if;
  if not exists (select 1 from public.profiles p where p.id = uid) then
    raise exception 'Pick a name before pouring' using errcode = 'P0001', hint = 'no_profile';
  end if;

  -- One pour at a time per user, so the throttle check below can't race.
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 0));

  -- A replayed id (a retry after a lost response) is not a new pour and is never throttled.
  if not exists (select 1 from public.pours o where o.client_pour_id = p_client_pour_id) then
    if exists (select 1 from public.pours o where o.user_id = uid and o.created_at > now() - interval '3 seconds') then
      raise exception 'Too fast, wait a few seconds' using errcode = 'P0001', hint = 'throttled';
    end if;
    insert into public.pours (user_id, client_pour_id) values (uid, p_client_pour_id)
    on conflict (client_pour_id) do nothing;
    if found then
      update public.beer_counter c set total = c.total + 1, updated_at = now() where c.id = 1;
    end if;
  end if;

  return query
    select (select c.total from public.beer_counter c where c.id = 1),
           (select count(*)::integer from public.pours o where o.user_id = uid);
end;
$$;

revoke execute on function public.record_pour(uuid) from public, anon;
grant execute on function public.record_pour(uuid) to authenticated;

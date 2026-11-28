-- Display names for anonymous (or later, linked) Supabase Auth users.
create table public.profiles (
  id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  display_name text not null
    check (char_length(display_name) between 1 and 24 and display_name = btrim(display_name)),
  created_at timestamptz not null default now()
);

-- Names are unique ignoring case, so "Sam" and "sam" can't both exist.
create unique index profiles_display_name_unique on public.profiles (lower(display_name));

alter table public.profiles enable row level security;
create policy "Profiles are public" on public.profiles for select to anon, authenticated using (true);
create policy "Create your own profile" on public.profiles for insert to authenticated with check (id = auth.uid());
create policy "Rename your own profile" on public.profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant insert (display_name), update (display_name) on public.profiles to authenticated;

-- Signed-in (anonymous) users have the `authenticated` role, and the original counter policy
-- only covers `anon`, so without this their total would show "—" after their first pour.
grant select on public.beer_counter to authenticated;
create policy "Signed-in users can read the beer total" on public.beer_counter for select to authenticated using (true);

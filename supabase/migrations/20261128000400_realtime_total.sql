-- Broadcast changes to the shared total so open pages update live. Realtime still applies
-- beer_counter's RLS, which lets anyone read it.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'beer_counter') then
    alter publication supabase_realtime add table public.beer_counter;
  end if;
end $$;

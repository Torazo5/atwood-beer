create table public.beer_counter (
  id smallint primary key default 1 check (id = 1),
  total bigint not null default 0 check (total >= 0),
  updated_at timestamptz not null default now()
);

alter table public.beer_counter enable row level security;

grant select on public.beer_counter to anon;

create policy "Anyone can read the beer total"
on public.beer_counter
for select
to anon
using (true);

insert into public.beer_counter (id, total) values (1, 0);

create function public.add_beers(p_amount bigint)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  new_total bigint;
begin
  if p_amount < 1 then
    raise exception 'amount must be positive';
  end if;

  update public.beer_counter
  set total = total + p_amount,
      updated_at = now()
  where id = 1
  returning total into new_total;

  return new_total;
end;
$$;

revoke all on function public.add_beers(bigint) from public, anon, authenticated;
grant execute on function public.add_beers(bigint) to service_role;

alter publication supabase_realtime add table public.beer_counter;;

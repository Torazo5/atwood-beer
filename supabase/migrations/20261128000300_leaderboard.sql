-- Top 50 pourers. A SECURITY DEFINER function rather than a view, because pours' RLS hides other
-- people's rows and only these aggregates should be public. Counts new pours only; the legacy
-- beers in beer_counter have no owner.
create function public.leaderboard()
returns table (user_id uuid, display_name text, beers integer, last_pour timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.display_name, count(*)::integer, max(o.created_at)
  from public.pours o
  join public.profiles p on p.id = o.user_id
  group by p.id, p.display_name
  order by count(*) desc, max(o.created_at) asc
  limit 50;
$$;

revoke execute on function public.leaderboard() from public;
grant execute on function public.leaderboard() to anon, authenticated;

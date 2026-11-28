# Rolling out names, per-user pours and the leaderboard

Every database change here is additive. The live site (edge function + `add_beers`) keeps working through steps 1–3, so the database goes first, then the frontend, and the old edge function is removed last.

Run these from a checkout of the top branch (`leaderboard/5-live-e2e`) with `npm install` done.

## 1. Link the CLI to prod

```sh
npx supabase login
npx supabase link --project-ref ubmphraqynrxcxmvgwab   # asks for the database password
```

## 2. Apply the migrations

`20261128000000_baseline.sql` describes tables that **already exist** in prod. Mark it as applied, never run it:

```sh
npx supabase migration repair --status applied 20261128000000
npx supabase db push --dry-run   # should list exactly: 000100_profiles, 000200_pours, 000300_leaderboard, 000400_realtime_total
npx supabase db push
```

Optional check in the SQL editor that prod's old function was atomic (it matters only until step 6):
`select pg_get_functiondef('public.add_beers'::regproc);` should be a single `update … set total = total + p_amount … returning total`.

## 3. Turn on anonymous sign-ins

Dashboard → Authentication → Sign In / Providers → **Allow anonymous sign-ins**: on.

Also recommended: Authentication → Rate Limits → *anonymous sign-ins*. The default is 30 per hour **per IP**, so on shared dorm wifi the 31st new person in an hour gets "Couldn't save your name". Raise it (for example to 300).

## 4. Merge the stack (this deploys the frontend)

Merge top-down so `main`, and therefore Vercel production, deploys once:
#5 into `leaderboard/4-leaders`, #4 into `leaderboard/3-pours`, #3 into `leaderboard/2-identity`, #2 into `leaderboard/1-local-stack`, then #1 into `main`.

## 5. Check production

On https://atwood-beer.vercel.app: "Add a beer" asks for a name, a pour adds 1 to Total (2031 + whatever was poured since) and sets Yours to 1, Leaders shows your name with 1, and a second open tab's Total goes up without a reload.

Rollback if something's wrong: revert the merge on `main`. The old frontend still works because the edge function and `add_beers` are still there.

## 6. Remove the password path

Once step 5 looks right:

```sh
npx supabase functions delete beer-counter --project-ref ubmphraqynrxcxmvgwab
```

This closes the hole where anyone could add any number of beers with `{"amount": …, "password": "beer"}`. Old tabs still running the previous frontend will show "Saved here; shared total unavailable" until they reload. Optionally drop the now-unused function in the SQL editor: `drop function public.add_beers;`.

## Notes

- Vercel preview deployments use the prod Supabase project (there are no `VITE_SUPABASE_*` env vars in Vercel). Pours made on a preview are real.
- The 2031 legacy beers stay in Total and belong to nobody. The leaderboard counts pours from now on.
- Moderation: to remove or rename someone, edit or delete their row in `profiles` (deleting the auth user cascades to their profile and pours; Total is not reduced).

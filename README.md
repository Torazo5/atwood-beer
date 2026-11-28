# atwood-beer

## Local development

Needs Docker (Docker Desktop, or `colima start`).

```sh
npm install
npx supabase start   # local Postgres/Auth/REST/Realtime with every migration applied
npm run dev:local    # the app, pointed at the local stack
npm test             # unit tests + DB tests against the local stack
```

`npm run dev` without `:local` talks to the production project. `npx supabase db reset` rebuilds the local DB from `supabase/migrations/`.

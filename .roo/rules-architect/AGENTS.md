# Architect Mode Rules (Non-Obvious Only)

General project rules live in the root `AGENTS.md`.

- **Monorepo isolation**: `blog/` (Astro, static output) and `game/` (Next.js) share no code or build tooling
- **Data integrity**: `relationMode = "prisma"` means no database foreign keys; integrity is the app's job, so plan cascades in code
- **API layer**: All game data flows through tRPC (superjson transformer, Zod input validation) between Next.js and Prisma
- **Auth**: Clerk `auth()` builds the tRPC context; usernames come from session claims to avoid a Clerk API call per request. The dev admin bypass needs `NODE_ENV=development` and `DEV_AUTH_BYPASS=1`
- **Caching**: React Query refetches every 60s (also in the background), with 30s stale time and 2 min cache; design reads to tolerate this
- **Prisma client**: Cached on `globalThis` outside production so dev hot reload doesn't exhaust connections
- **Config validation**: Every env var goes through the Zod schema in `src/env.mjs`

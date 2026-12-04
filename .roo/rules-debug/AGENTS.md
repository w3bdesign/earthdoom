# Debug Mode Rules (Non-Obvious Only)

Paths are relative to `game/`. General project rules live in the root `AGENTS.md`.

- **Startup crash**: Invalid or missing env vars fail fast in `src/env.mjs`; check that first
- **Auth in dev**: Anonymous requests act as `"admin"` only when `NODE_ENV=development` **and** `DEV_AUTH_BYPASS=1`; otherwise protected procedures throw `UNAUTHORIZED`
- **Error messages**: In production, `INTERNAL_SERVER_ERROR` responses say only "Internal server error"; the real error is logged server-side
- **Prisma logging**: Query logging is commented out in `src/server/db.ts`; re-enable it there temporarily
- **Missing Prisma client**: `.npmrc` sets `ignore-scripts=true`, so run `npm run prisma:generate` after installing
- **Tests and lint**: `DATABASE_URL` must be set (any valid URL) or env validation fails; no database is contacted
- **Fake timers**: `vitest.setup.ts` points a global `jest` shim at `vi.advanceTimersByTime` so Testing Library's `waitFor` works with `vi.useFakeTimers()`
- **`server-only` imports**: Tests stub it via `test-stubs/server-only.ts`
- **Stale data**: Queries refetch every 60s, are fresh for 30s and cached for 2 min (`src/utils/query-client.ts`)

# Code Mode Rules (Non-Obvious Only)

Paths are relative to `game/`. General project rules live in the root `AGENTS.md`.

- **Imports**: Use inline type imports (`import { type Foo }`); ESLint `consistent-type-imports` uses `fixStyle: "inline-type-imports"`
- **Unused values**: Prefix unused vars, args and caught errors with `_`
- **Prisma client**: Import `prisma` from `@/server/db`; the generated client lives in `src/generated/prisma` (not `@prisma/client`)
- **Relations**: `relationMode = "prisma"` means no database foreign keys; delete or update related rows yourself
- **Auth in procedures**: Read `ctx.userId` / `ctx.username`; never hardcode `"admin"`. The dev bypass is handled in `src/server/api/trpc.ts`
- **New env vars**: Add them to both the `server`/`client` Zod schema and the `processEnv` object in `src/env.mjs`, or the app fails on startup
- **Tests**: Write Vitest tests in `src/__tests__/`. Values a `vi.mock` factory reads eagerly must come from `vi.hoisted()`
- **Coverage**: Some files have 90% per-file thresholds in `vitest.config.mts`; keep them covered when you change them

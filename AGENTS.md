# AGENTS.md

This file provides guidance to agents when working with code in this repository.

## Monorepo Structure

- `blog/` - Astro static site (earthdoom.com)
- `game/` - Next.js T3 stack app (game interface)
- `tools/` - Standalone utilities (battle calculator, database tools, docs)
- `docs/` - Screenshots used by the README
- Commands must be run from respective subdirectories, not project root

## Game App (T3 Stack) Non-Obvious Patterns

- **Authentication bypass**: With `NODE_ENV=development` **and** `DEV_AUTH_BYPASS=1`, anonymous tRPC requests act as the seeded `"admin"` player (see `src/server/api/trpc.ts`)
- **Install scripts are off**: `.npmrc` sets `ignore-scripts=true`, so `npm install` does not run `postinstall`; run `npm run prisma:generate` yourself after installing
- **Generated Prisma client**: Output goes to `src/generated/prisma` (import from `@/generated/prisma/client`); Prisma config lives in `prisma.config.ts`. Nothing type-checks until `prisma:generate` has run
- **Database**: Uses `relationMode = "prisma"` instead of foreign keys in schema
- **Environment**: Custom env validation crashes app on invalid vars (see `src/env.mjs`)
- **tRPC queries**: Auto-refetch every 60 seconds + background refetching enabled
- **Module paths**: `vitest.config.mts` maps `@/` and `server/` to `src/` and stubs `server-only` (`test-stubs/server-only.ts`)
- **Refresh command**: `npm run refresh` removes node_modules, package-lock, reinstalls + formats

## Code Style (Project-Specific)

- **TypeScript imports**: Use inline type imports (`import { type Foo }`)
- **Unused variables**: Prefix with underscore to avoid lint errors
- **Tailwind classes**: Auto-sorted by prettier-plugin-tailwindcss

## Testing Requirements

- Tests run on Vitest with the `jsdom` environment and globals (`vi`, `describe`, `expect`)
- `vitest.setup.ts` loads `@testing-library/jest-dom/vitest` matchers, mocks `matchMedia`, and points a global `jest.advanceTimersByTime` at Vitest so Testing Library's `waitFor`/`findBy` work with `vi.useFakeTimers()`
- `vi.mock` is hoisted above imports: if a mock factory needs values eagerly, create them with `vi.hoisted()`
- Per-file coverage thresholds live in `vitest.config.mts` (istanbul provider)
- Under jsdom, `src/env.mjs` only validates client vars and its Proxy **throws** when code reads a server var (`NODE_ENV`, `DATABASE_URL`, ...): mock `@/env.mjs` in tests that reach such code (see `src/__tests__/server/api/trpc.test.ts`)
- `prisma.config.ts` reads `env("DATABASE_URL")`, so `prisma:generate` needs it set (any valid URL; no database is contacted). CI sets it for every game job
- ESLint uses flat config (`eslint.config.mjs`); type-aware rules need the generated Prisma client, so run `prisma:generate` before `npm run lint`

## Commands (Non-Standard)

```bash
# Blog (run from blog/ directory)
npm run check             # Astro validation
npm run test:e2e:install  # Download Chromium for Playwright (once)
npm run test:e2e          # Playwright e2e + axe scans in e2e/; builds and previews the site on port 4322

# Game (run from game/ directory)
npm test                 # Vitest (vitest run)
npm run lint             # ESLint (lint:fix to autofix)
npm run typecheck        # tsc --noEmit (needs prisma:generate first)
npm run format:check     # Prettier check (format to fix)
npm run fallow           # Coverage of every file (no thresholds) + fallow analysis
npm run refresh          # Full clean reinstall + format
npm run prisma:generate  # Manual Prisma generation
```

## CI (`.github/workflows/`)

- `ci.yml`: one `Checks` job for the game (lint, typecheck, format). No build job: Vercel builds every push
- `test.yml`: Vitest + Codecov
- `blog.yml`: `astro check` + build + Playwright e2e against that build
- `semgrep.yml`: Semgrep SAST (`p/default`, `p/typescript`, `p/react`, `p/nextjs`), SARIF to code scanning; ignores in `.semgrepignore`
- These run on PRs and on pushes to `master` only (not `develop`, to avoid running twice for an open PR), and are meant to be required status checks on `master`. Run the same commands locally before pushing
- Actions are pinned to commit SHAs with a version comment; Renovate updates them

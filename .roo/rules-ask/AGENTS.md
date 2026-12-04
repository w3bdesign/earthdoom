# Ask Mode Rules (Non-Obvious Only)

General project rules live in the root `AGENTS.md`.

- **Two separate apps**: `blog/` is a static Astro site (MDX, sitemap, Tailwind via Vite); `game/` is a Next.js T3 app (tRPC + Prisma + Clerk)
- **Where things live in `game/`**: tRPC routers in `src/server/api/routers/`, pages in `src/app/(game)/`, the Prisma schema in `prisma/schema.prisma`, the env schema in `src/env.mjs`
- **Database**: PostgreSQL through the `@prisma/adapter-pg` driver adapter; relations exist only in Prisma (`relationMode = "prisma"`)
- **Testing**: Vitest with jsdom (not Jest); configuration is in `vitest.config.mts`
- **Scripts**: One-off database utilities live in `game/scripts/` (e.g. `fix-constructs.ts`)
- **Blog posts**: Excluded from the sitemap for now; they are placeholders

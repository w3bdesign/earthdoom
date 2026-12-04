import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const src = fileURLToPath(new URL("./src", import.meta.url));
const t90 = { branches: 90, functions: 90, lines: 90, statements: 90 };

// `vitest --mode fallow` (npm run fallow) measures every source file, with no
// thresholds, so fallow's CRAP scoring sees the whole codebase.
const fallowExclude = ["src/**/__tests__/**", "src/**/*.d.ts", "src/generated/**"];

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  resolve: {
    alias: [
      { find: /^@\/(.*)$/, replacement: `${src}/$1` },
      { find: /^server\/(.*)$/, replacement: `${src}/server/$1` },
      {
        find: /^server-only$/,
        replacement: fileURLToPath(
          new URL("./test-stubs/server-only.ts", import.meta.url),
        ),
      },
    ],
  },
  test: {
    globals: true,
    environment: "jsdom",
    setupFiles: ["./vitest.setup.ts"],
    include: ["src/**/*.test.{ts,tsx}"],
    exclude: [".next/**", "node_modules/**"],
    coverage: {
      provider: "istanbul",
      reporter: ["text", "json", "lcov", "clover"],
      include: ["src/**/*.{ts,tsx}"],
      exclude: mode === "fallow" ? fallowExclude : [
        "src/**/*.d.ts",
        "src/**/__mocks__/**",
        "src/**/__tests__/**",
        "src/generated/**",
        "src/env.mjs",
        "src/app/api/**",
        "src/app/layout.tsx",
        // Server components / RSC wiring: exercised by the build and browser checks
        "src/app/\\(game\\)/layout.tsx",
        "src/app/\\(game\\)/GameGate.tsx",
        "src/app/\\(game\\)/{mail,news,contnews,ranking,country,alliance,military,spying}/page.tsx",
        "src/trpc/server.ts",
        "src/utils/trpc-provider.tsx",
        "src/server/**",
        "src/proxy.ts",
        "src/components/features/**",
      ],
      thresholds: mode === "fallow" ? undefined : {
        "src/app/\\(game\\)/construct/page.tsx": t90,
        "src/app/\\(game\\)/energy/page.tsx": t90,
        "src/app/\\(game\\)/page.tsx": t90,
        "src/app/\\(game\\)/mail/_components/MailView.tsx": t90,
        "src/app/\\(game\\)/military/_components/MilitaryView.tsx": t90,
        "src/app/\\(game\\)/production/page.tsx": t90,
        "src/app/\\(game\\)/resources/page.tsx": t90,
        "src/app/\\(game\\)/spying/_components/SpyingView.tsx": t90,
        "src/components/ui/tables/FleetTable.tsx": t90,
        "src/components/ui/tables/DataTable.tsx": t90,
        "src/components/ui/tables/UnitsTable.tsx": t90,
        "src/components/ui/tables/LandTable.tsx": t90,
        "src/components/ui/tables/BDUTable.tsx": t90,
        "src/components/ui/notifications/RenderIncoming.tsx": t90,
        "src/components/common/Loader/LoadingSpinner.tsx": t90,
        "src/components/common/Header/Information.tsx": t90,
        "src/components/common/Header/constants/LINKS.ts": t90,
        "src/components/common/Layout/Footer.tsx": t90,
        "src/utils/hooks.ts": t90,
        "src/utils/functions.tsx": { ...t90, branches: 80 },
        "src/components/common/PageShell.tsx": t90,
        "src/components/common/Button.tsx": t90,
      },
    },
  },
}));

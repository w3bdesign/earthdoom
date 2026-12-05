import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

const src = fileURLToPath(new URL("./src", import.meta.url));

// `vitest --mode fallow` (npm run fallow) measures every source file, with no
// thresholds, so fallow's CRAP scoring sees the whole codebase.
const fallowExclude = [
  "src/**/__tests__/**",
  "src/**/*.d.ts",
  "src/generated/**",
];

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
      exclude:
        mode === "fallow"
          ? fallowExclude
          : [
              "src/**/*.d.ts",
              "src/**/__mocks__/**",
              "src/**/__tests__/**",
              "src/generated/**",
              "src/test-utils/**",
              // Validates process.env at import time; tests mock it instead
              "src/env.mjs",
              // Root html shell: next/font + providers, no logic of its own
              "src/app/layout.tsx",
            ],
      thresholds:
        mode === "fallow"
          ? undefined
          : { statements: 100, branches: 100, functions: 100, lines: 100 },
    },
  },
}));

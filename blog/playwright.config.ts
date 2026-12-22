import { defineConfig, devices } from "@playwright/test";

const CI = !!process.env.CI;
// Not 4321, so a running dev server is left alone.
const PORT = 4322;
// --ignore-lock keeps the server in the foreground (Astro backgrounds it when an AI agent runs it)
// and lets it start next to a preview that is already open.
const preview = `npm run preview -- --port ${PORT} --ignore-lock`;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: {
    // The tests run against the built site. CI has already built it in an earlier step.
    command: CI ? preview : `npm run build && ${preview}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});

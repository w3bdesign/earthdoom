import { expect, test, type Page } from "@playwright/test";
import { SECTIONS } from "../src/components/Manual/sections";

const ENTRIES = [
  ...SECTIONS.map(({ id, title }) => ({ id, title })),
  { id: "battle-calculator", title: "Battle calculator" },
  { id: "damage-table", title: "Damage table" },
];

const contents = (page: Page) => page.getByRole("navigation", { name: "Manual contents" });

test.beforeEach(async ({ page }) => {
  await page.goto("/manual/");
});

test("the contents list starts open on desktop and closed on mobile", async ({ page, isMobile }) => {
  const firstLink = contents(page).getByRole("link").first();
  if (isMobile) {
    await expect(firstLink).toBeHidden();
    await contents(page).getByText("Contents", { exact: true }).click();
  }
  await expect(firstLink).toBeVisible();
});

test("every section has a heading and a contents link", async ({ page, isMobile }) => {
  if (isMobile) await contents(page).getByText("Contents", { exact: true }).click();
  await expect(contents(page).getByRole("link")).toHaveText(ENTRIES.map(({ title }) => title));
  for (const { id, title } of ENTRIES) {
    await expect(contents(page).getByRole("link", { name: title, exact: true })).toHaveAttribute("href", `#${id}`);
    await expect(page.locator(`#${id}`).getByRole("heading", { level: 2, name: title, exact: true })).toBeVisible();
  }
});

test("a contents link jumps to its section and is marked as current", async ({ page, isMobile }) => {
  if (isMobile) await contents(page).getByText("Contents", { exact: true }).click();
  // From the middle of the manual, so there is room to scroll in both directions.
  const { id, title } = ENTRIES[Math.floor(ENTRIES.length / 2)];
  const link = contents(page).getByRole("link", { name: title, exact: true });

  await expect(link).not.toHaveAttribute("aria-current");
  await link.click();

  await expect(page).toHaveURL(`/manual/#${id}`);
  await expect(page.locator(`#${id}`).getByRole("heading", { level: 2 })).toBeInViewport();
  await expect(link).toHaveAttribute("aria-current", "true");
  await expect(contents(page).locator("[aria-current]")).toHaveCount(1);

  // Just below the sticky header, not a second header's height further down.
  const header = (await page.getByRole("banner").boundingBox())!;
  await expect
    .poll(async () => (await page.locator(`#${id}`).boundingBox())!.y - header.height)
    .toBeLessThan(40);
  expect((await page.locator(`#${id}`).boundingBox())!.y).toBeGreaterThanOrEqual(header.height);
});

test("the contents list follows the window between small and large sizes", async ({ page, isMobile }) => {
  test.skip(isMobile, "desktop only");
  const firstLink = contents(page).getByRole("link").first();
  await page.setViewportSize({ width: 600, height: 800 });
  await expect(firstLink).toBeHidden();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(firstLink).toBeVisible();
});

import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { MISSING_PAGE, onlyOn, PAGE_TYPES } from "./helpers";

async function expectAccessible(page: Page) {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  // Only what is needed to find the problem; the full result is very long.
  const summary = violations.map(({ id, help, nodes }) => ({ id, help, targets: nodes.map((node) => node.target) }));
  expect(summary).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  // No half-finished fades while colours are being measured.
  await page.emulateMedia({ reducedMotion: "reduce" });
});

for (const { name, path } of [...PAGE_TYPES, { name: "404", path: async () => MISSING_PAGE }]) {
  test(`${name} page has no WCAG A/AA violations`, async ({ page }) => {
    await page.goto(await path(page));
    await expectAccessible(page);
  });
}

test.describe("mobile menu", () => {
  onlyOn("mobile");

  test("the open menu has no WCAG A/AA violations", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Open menu" }).click();
    await expect(page.locator("#mobile-menu .menu-item").last()).toHaveCSS("opacity", "1");
    await expectAccessible(page);
  });
});

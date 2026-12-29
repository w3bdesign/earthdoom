import { expect, test, type Page } from "@playwright/test";
import { NAV_LINKS, PLAY_URL } from "../src/consts";
import { onlyOn } from "./helpers";

test.describe("desktop navigation", () => {
  onlyOn("desktop");

  test("the header links to every page and marks the current one", async ({ page }) => {
    await page.goto("/manual/");
    const nav = page.getByRole("banner").getByRole("navigation", { name: "Main" });
    for (const { label, href } of NAV_LINKS) {
      const link = nav.getByRole("link", { name: label });
      await expect(link).toHaveAttribute("href", href);
      if (href === "/manual/") await expect(link).toHaveAttribute("aria-current", "page");
      else await expect(link).not.toHaveAttribute("aria-current");
    }
    await expect(nav.getByRole("link", { name: "Play now" })).toHaveAttribute("href", PLAY_URL);
    await expect(page.getByRole("button", { name: "Open menu" })).toBeHidden();

    await nav.getByRole("link", { name: "Home" }).click();
    await expect(page).toHaveURL("/");
  });

  test("the home page leaves out the header navigation", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("banner")).toBeVisible();
    await expect(page.getByRole("banner").getByRole("navigation")).toHaveCount(0);
  });
});

test("page transitions are off under reduced motion", async ({ page }) => {
  const revealed = () =>
    page.evaluate(() => (window as unknown as { transition?: boolean }).transition);
  await page.addInitScript(() => {
    window.addEventListener("pagereveal", (event) => {
      (window as unknown as { transition?: boolean }).transition = Boolean(event.viewTransition);
    });
  });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await page.locator("#hero").getByRole("link", { name: "Read the manual" }).click();
  await expect(page).toHaveURL("/manual/");
  await expect.poll(revealed).toBe(false);
});

test.describe("mobile menu", () => {
  onlyOn("mobile");

  const menu = (page: Page) => page.locator("#mobile-menu");
  const toggle = (page: Page) => page.getByRole("banner").locator("button[aria-controls='mobile-menu']");

  async function expectOpen(page: Page) {
    await expect(menu(page)).toBeVisible();
    await expect(toggle(page)).toHaveAttribute("aria-expanded", "true");
    await expect(toggle(page)).toHaveAccessibleName("Close menu");
  }

  async function expectClosed(page: Page) {
    await expect(menu(page)).toBeHidden();
    await expect(toggle(page)).toHaveAttribute("aria-expanded", "false");
    await expect(toggle(page)).toHaveAccessibleName("Open menu");
  }

  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await expectClosed(page);
    await toggle(page).click();
    await expectOpen(page);
  });

  test("closes with the button", async ({ page }) => {
    await toggle(page).click();
    await expectClosed(page);
  });

  test("closes with Escape and returns focus to the button", async ({ page }) => {
    await menu(page).getByRole("link", { name: "Manual" }).focus();
    await page.keyboard.press("Escape");
    await expectClosed(page);
    await expect(toggle(page)).toBeFocused();
  });

  test("closes with a tap on the overlay", async ({ page }) => {
    const box = (await menu(page).boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height - 20);
    await expectClosed(page);
  });

  test("links to every page and is closed after navigating", async ({ page }) => {
    for (const { label, href } of NAV_LINKS) {
      await expect(menu(page).getByRole("link", { name: label })).toHaveAttribute("href", href);
    }
    await expect(menu(page).getByRole("link", { name: "Play now" })).toHaveAttribute("href", PLAY_URL);

    await menu(page).getByRole("link", { name: "Manual" }).click();
    await expect(page).toHaveURL("/manual/");
    await expectClosed(page);
  });

  test("closes when the window grows to desktop size", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 800 });
    await expect(menu(page)).toBeHidden();
    await expect(toggle(page)).toHaveAttribute("aria-expanded", "false");
  });
});

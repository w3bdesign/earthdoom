import { expect, test } from "@playwright/test";
import { SITE_TITLE } from "../src/consts";
import { MISSING_PAGE, onlyOn, PAGE_TYPES, postPaths } from "./helpers";

for (const { name, path } of PAGE_TYPES) {
  test(`${name} page loads without errors`, async ({ page }) => {
    const target = await path(page);
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (message.type() === "error") errors.push(message.text());
    });

    const response = await page.goto(target);

    expect(response?.status()).toBe(200);
    await expect(page).toHaveTitle(new RegExp(SITE_TITLE));
    await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, "horizontal page overflow in px").toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);
  });
}

test("an unknown URL shows the 404 page with a way home", async ({ page }) => {
  const response = await page.goto(MISSING_PAGE);
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  await page.getByRole("link", { name: "Back to home" }).click();
  await expect(page).toHaveURL("/");
});

test("the skip link is the first Tab stop and leads to the content", async ({ page }) => {
  await page.goto("/manual/");
  await page.keyboard.press("Tab");
  const skipLink = page.getByRole("link", { name: "Skip to content" });
  await expect(skipLink).toBeFocused();
  await expect(skipLink).toBeInViewport();

  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/manual/#main");
  await expect(page.locator("main#main")).toBeVisible();
});

test.describe("links", () => {
  onlyOn("desktop");

  test("every internal link and anchor resolves", async ({ page, baseURL }) => {
    const sources = ["/", "/manual/", "/blog/", MISSING_PAGE, ...(await postPaths(page))];
    const targets = new Map<string, string>(); // link -> page it was found on
    for (const source of sources) {
      await page.goto(source);
      const links = await page
        .locator("a[href]")
        .evaluateAll((elements) => elements.map((element) => (element as HTMLAnchorElement).href));
      for (const link of links) {
        if (new URL(link).origin === new URL(baseURL!).origin) targets.set(link, source);
      }
    }
    expect(targets.size).toBeGreaterThan(0);

    const broken: string[] = [];
    // The 404 page's own skip link points at the missing URL itself.
    const missing = new URL(MISSING_PAGE, baseURL).href;
    for (const [link, source] of targets) {
      if (link.startsWith(missing)) continue;
      const { hash } = new URL(link);
      const response = await page.request.get(link);
      const found =
        response.ok() &&
        (!hash ||
          (await page.evaluate(
            ([html, id]) => !!new DOMParser().parseFromString(html, "text/html").getElementById(id),
            [await response.text(), decodeURIComponent(hash.slice(1))],
          )));
      if (!found) broken.push(`${link} (on ${source})`);
    }
    expect(broken).toEqual([]);
  });
});

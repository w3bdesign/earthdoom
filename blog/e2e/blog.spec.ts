import { expect, test } from "@playwright/test";

test("posts are listed newest first", async ({ page }) => {
  await page.goto("/blog/");
  const dates = await page
    .getByRole("main")
    .locator("li time")
    .evaluateAll((times) => times.map((time) => Date.parse((time as HTMLTimeElement).dateTime)));
  expect(dates.length).toBeGreaterThan(0);
  expect(dates).toEqual([...dates].sort((a, b) => b - a));
});

test("a post opens from the list and links back to it", async ({ page }) => {
  await page.goto("/blog/");
  const link = page.getByRole("main").getByRole("listitem").getByRole("link").first();
  const href = (await link.getAttribute("href"))!;
  const linkText = await link.innerText();

  await link.click();
  await expect(page).toHaveURL(href);
  const title = await page.getByRole("heading", { level: 1 }).innerText();
  expect(linkText).toContain(title);

  await page.getByRole("link", { name: "All posts" }).click();
  await expect(page).toHaveURL("/blog/");
});

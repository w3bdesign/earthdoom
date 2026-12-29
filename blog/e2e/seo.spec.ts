import { expect, test, type Page } from "@playwright/test";
import { PLAY_URL } from "../src/consts";
import { MISSING_PAGE, onlyOn, postPaths } from "./helpers";

const SITE = "https://www.earthdoom.com";

onlyOn("desktop");

const canonical = (page: Page) => page.locator("link[rel='canonical']");
const robots = (page: Page) => page.locator("meta[name='robots']");

/** Text of every `selector` element in an XML file on the site. */
async function xmlValues(page: Page, path: string, selector: string) {
  const response = await page.request.get(path);
  expect(response.status()).toBe(200);
  return page.evaluate(
    ([xml, query]) => {
      const doc = new DOMParser().parseFromString(xml, "text/xml");
      if (doc.querySelector("parsererror")) throw new Error("Invalid XML");
      return [...doc.querySelectorAll(query)].map((element) => element.textContent);
    },
    [await response.text(), selector],
  );
}

for (const path of ["/", "/manual/"]) {
  test(`${path} can be indexed and has a canonical URL`, async ({ page }) => {
    await page.goto(path);
    await expect(canonical(page)).toHaveAttribute("href", SITE + path);
    await expect(robots(page)).toHaveCount(0);
  });
}

test("the blog and the 404 page stay out of search", async ({ page }) => {
  for (const path of ["/blog/", ...(await postPaths(page)), MISSING_PAGE]) {
    await page.goto(path);
    await expect(robots(page)).toHaveAttribute("content", "noindex");
    await expect(canonical(page)).toHaveCount(0);
  }
});

test("the home page describes the game in structured data", async ({ page }) => {
  await page.goto("/");
  const data = JSON.parse((await page.locator("script[type='application/ld+json']").textContent())!);
  const game = data["@graph"].find((item: { "@type": string }) => item["@type"] === "VideoGame");
  expect(game).toMatchObject({ url: `${SITE}/`, offers: { price: 0, url: PLAY_URL } });
});

test("every page can prerender the game's login page and the site's own pages", async ({ page }) => {
  for (const path of ["/", "/manual/"]) {
    await page.goto(path);
    const rules = JSON.parse((await page.locator("script[type='speculationrules']").textContent())!);
    expect(rules.prerender[0].where.or).toEqual([{ href_matches: "/*" }, { href_matches: PLAY_URL }]);
  }
});

test("the RSS feed has the same posts as the blog", async ({ page }) => {
  const posts = await postPaths(page);
  expect(await xmlValues(page, "/rss.xml", "item > link")).toEqual(posts.map((path) => SITE + path));
});

test("the sitemap lists the manual but not the blog", async ({ page }) => {
  const [sitemap] = await xmlValues(page, "/sitemap-index.xml", "sitemap > loc");
  const urls = await xmlValues(page, new URL(sitemap!).pathname, "url > loc");
  expect(urls).toContain(`${SITE}/`);
  expect(urls).toContain(`${SITE}/manual/`);
  expect(urls.filter((url) => url?.includes("/blog"))).toEqual([]);
});

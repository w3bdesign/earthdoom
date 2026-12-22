import { test, type Page } from "@playwright/test";

/** Skip the current test (or describe block) unless it runs in the given project. */
export function onlyOn(project: "desktop" | "mobile") {
  test.skip(({ isMobile }) => isMobile !== (project === "mobile"), `${project} only`);
}

/** Paths of the blog posts, in the order the blog page lists them. */
export async function postPaths(page: Page): Promise<string[]> {
  await page.goto("/blog/");
  return page
    .getByRole("main")
    .getByRole("listitem")
    .getByRole("link")
    .evaluateAll((links) => links.map((link) => new URL((link as HTMLAnchorElement).href).pathname));
}

/** One page of each type. The blog post is whichever is newest. */
export const PAGE_TYPES: { name: string; path: (page: Page) => Promise<string> }[] = [
  { name: "home", path: async () => "/" },
  { name: "manual", path: async () => "/manual/" },
  { name: "blog", path: async () => "/blog/" },
  { name: "blog post", path: async (page) => (await postPaths(page))[0] },
];

export const MISSING_PAGE = "/no-such-page/";

import { expect, test, type Page } from "@playwright/test";
import { PLAY_URL } from "../src/consts";

const hero = (page: Page) => page.locator("#hero");

/** Wait until the globe has drawn something on its canvas. */
async function expectGlobeDrawn(page: Page) {
  await expect
    .poll(() =>
      hero(page)
        .locator("canvas")
        .evaluate((canvas: HTMLCanvasElement) => {
          if (!canvas.width) return false;
          const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
          return data.some((value) => value > 0);
        }),
    )
    .toBe(true);
}

test("the hero links to the game and the manual", async ({ page }) => {
  await page.goto("/");
  await expect(hero(page).getByRole("link", { name: "Play now" })).toHaveAttribute("href", PLAY_URL);
  await hero(page).getByRole("link", { name: "Read the manual" }).click();
  await expect(page).toHaveURL("/manual/");
});

test("the background animation can be paused and resumed", async ({ page }) => {
  await page.goto("/");
  await expectGlobeDrawn(page);
  const pause = hero(page).getByRole("button", { name: "Pause the background animation" });
  const play = hero(page).getByRole("button", { name: "Play the background animation" });

  await pause.click();
  await expect(play).toBeVisible();
  await expect(pause).toHaveCount(0);

  await play.click();
  await expect(pause).toBeVisible();
});

test("reduced motion shows a still globe without a pause button", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  await expectGlobeDrawn(page);
  await expect(hero(page).getByRole("button")).toHaveCount(0);
});

test("the pause button follows a change of the reduced motion setting", async ({ page }) => {
  await page.goto("/");
  const pause = hero(page).getByRole("button", { name: "Pause the background animation" });
  await expect(pause).toBeVisible();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(pause).toBeHidden();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(pause).toBeVisible();
});

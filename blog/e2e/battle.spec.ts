import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { ATTACKER_UNITS, DEFENDER_UNITS } from "../src/data/combat";
import {
  parseCount,
  resolveTick,
  simulate,
  survivors,
  type AttackerFleet,
  type BattleInput,
  type DefenderFleet,
  type Land,
} from "../src/scripts/battle";
import { onlyOn } from "./helpers";

/**
 * One-tick battles recorded from the game's original ticker: one attacker, no helpers, defender at
 * home. Extracted from the ticker port's characterization goldens.
 */
interface RecordedBattle {
  name: string;
  input: BattleInput;
  expected: {
    attackerLost: AttackerFleet;
    defenderLost: DefenderFleet;
    blocked: number;
    land: Land;
    salvage: { credits: number; titanium: number };
  };
}
const BATTLES: RecordedBattle[] = JSON.parse(readFileSync(new URL("./fixtures/battles.json", import.meta.url), "utf8"));

const fleet = <K extends string>(keys: readonly K[], units: Partial<Record<K, number>>) =>
  Object.fromEntries(keys.map((key) => [key, units[key] ?? 0])) as Record<K, number>;
const battle = (attacker: Partial<AttackerFleet>, defender: Partial<DefenderFleet>, land: Partial<Land> = {}) => ({
  attacker: fleet(ATTACKER_UNITS, attacker),
  defender: fleet(DEFENDER_UNITS, defender),
  land: { titanium: 0, houses: 0, undeveloped: 0, ...land },
});

test.describe("rules", () => {
  onlyOn("desktop"); // No browser involved, so once is enough.

  for (const { name, input, expected } of BATTLES) {
    test(`matches the ticker: ${name}`, () => {
      const { salvage, ...tick } = resolveTick(input);
      const { salvage: expectedSalvage, ...rest } = expected;
      expect(tick).toEqual(rest);
      for (const resource of ["credits", "titanium"] as const) {
        expect(expectedSalvage[resource]).toBeGreaterThanOrEqual(salvage[resource].min);
        expect(expectedSalvage[resource]).toBeLessThanOrEqual(salvage[resource].max);
      }
    });
  }

  test("no land and no Grabbers takes nothing", () => {
    const { land, blocked } = resolveTick(battle({ infinitys: 10 }, { infinitys: 10 }));
    expect(land).toEqual({ titanium: 0, houses: 0, undeveloped: 0 });
    expect(blocked).toBe(0);
  });

  test("a second tick starts with the survivors", () => {
    // 60 Goliaths destroy floor(60 * 1.6 / 1.2) = 80 Infantry a tick; 100 Infantry destroy
    // floor(100 * 0.015 / 1.2) = 1 Goliath. In tick 2, 59 Goliaths finish the last 20.
    // 50 Grabbers are over 10% of the land: 10 of 100, then 9 of 90, and each one stays there.
    // Infantry also shoots down floor(1.25) = 1 Grabber in tick 1.
    const { ticks, total } = simulate(battle({ warfrigs: 60, astropods: 50 }, { infinitys: 100 }, { titanium: 100 }), 2);
    expect(ticks.map((tick) => tick.defenderLost.infinitys)).toEqual([80, 20]);
    expect(ticks.map((tick) => tick.attackerLost.warfrigs)).toEqual([1, 0]);
    expect(ticks.map((tick) => tick.land.titanium)).toEqual([10, 9]);
    expect(total.attackerLost.astropods).toBe(1 + 10 + 9);
  });

  test("several ticks equal the same ticks one at a time", () => {
    for (const { input } of BATTLES) {
      let state = input;
      for (const tick of simulate(input, 5).ticks) {
        expect(tick).toEqual(resolveTick(state));
        state = survivors(state, tick);
        for (const side of [state.attacker, state.defender, state.land]) {
          expect(Math.min(...Object.values(side))).toBeGreaterThanOrEqual(0);
        }
      }
    }
  });

  test("counts accept blanks and separators, and reject the rest", () => {
    expect(["", " ", "0", "1,000", "12 500", "9999999"].map(parseCount)).toEqual([0, 0, 0, 1000, 12500, 9999999]);
    expect(["-1", "1.5", "ten", "1e3", "10000000"].map(parseCount)).toEqual([null, null, null, null, null]);
  });
});

const calculator = (page: Page) => page.locator("#battle-calculator");
const field = (page: Page, name: string) => calculator(page).getByRole("textbox", { name, exact: true });
const output = (page: Page, name: string) => calculator(page).locator(`[data-out="${name}"]`);
const calculate = (page: Page) => calculator(page).getByRole("button", { name: "Calculate battle" }).click();

test.describe("calculator", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/manual/");
  });

  test("calculates the battle that was entered", async ({ page }) => {
    for (const input of await calculator(page).getByRole("textbox").all()) await input.fill("");
    await field(page, "Attacker Goliaths").fill("60");
    await field(page, "Attacker Grabbers").fill("50");
    await field(page, "Defender Infantry").fill("100");
    await field(page, "Titanium").fill("100");
    await expect(page.getByText("You changed the numbers.")).toBeVisible();
    await calculator(page).getByRole("radio", { name: "2" }).check();
    await calculate(page);

    await expect(page.getByText("You changed the numbers.")).toBeHidden();
    await expect(calculator(page).getByRole("status")).toHaveText(
      "After 2 ticks, the attacker takes 19 of 100 land and loses 21 of 110 units. The defender loses 100 of 100 units.",
    );
    await expect(output(page, "d-infinitys-left")).toHaveText("0");
    await expect(output(page, "a-astropods-lost")).toHaveText("20");
    // Units nobody sent are left out of the result.
    await expect(output(page, "a-wraiths-lost")).toBeHidden();

    await calculator(page).getByText("Tick by tick").click();
    await expect(calculator(page).locator("[data-tick]:visible")).toHaveCount(2);
  });

  test("points at a wrong number and keeps the last result", async ({ page }) => {
    const before = await calculator(page).getByRole("status").textContent();
    const input = field(page, "Defender Shadows");
    await input.fill("ten");
    await calculate(page);

    await expect(input).toBeFocused();
    await expect(input).toHaveAttribute("aria-invalid", "true");
    await expect(input).toHaveAccessibleDescription("Enter a whole number up to 9,999,999.");
    await expect(calculator(page).getByRole("status")).toHaveText(before!);

    const { violations } = await new AxeBuilder({ page }).include("#battle-calculator").analyze();
    expect(violations.map(({ id }) => id)).toEqual([]);

    await input.fill("10");
    await expect(input).not.toHaveAttribute("aria-invalid");
  });

  test("asks for an attacker when there is none", async ({ page }) => {
    for (const input of await calculator(page).getByRole("textbox", { name: /^Attacker/ }).all()) await input.fill("");
    await calculate(page);
    const first = field(page, "Attacker Infantry");
    await expect(first).toBeFocused();
    await expect(first).toHaveAccessibleDescription("Send at least one attacking unit.");
  });

  test("typing in a clicked field replaces its number", async ({ page }) => {
    const input = field(page, "Attacker Infantry");
    await input.click();
    await expect.poll(() => input.evaluate((el: HTMLInputElement) => el.selectionEnd! - el.selectionStart!)).toBe(3);
    await page.keyboard.type("5");
    await expect(input).toHaveValue("5");
  });

  test("one click on a button is enough while a wrong number is being edited", async ({ page }) => {
    const input = field(page, "Defender Shadows");
    await input.fill("ten");
    await calculator(page).getByRole("button", { name: "Reset example" }).click();
    await expect(input).toHaveValue("120");
    await expect(input).not.toHaveAttribute("aria-invalid");
  });

  test("a defender without units still gives a result", async ({ page }) => {
    for (const input of await calculator(page).getByRole("textbox", { name: /^Defender/ }).all()) await input.fill("");
    await calculate(page);
    await expect(calculator(page).getByRole("status")).toContainText("The defender loses 0 of 0 units.");
    await expect(calculator(page).getByRole("cell", { name: "No units" })).toHaveCount(1);
    await expect(calculator(page).getByRole("status")).toBeInViewport();
  });

  test("reset brings the example back", async ({ page }) => {
    const before = await calculator(page).getByRole("status").textContent();
    await field(page, "Attacker Goliaths").fill("9000");
    await calculate(page);
    await expect(calculator(page).getByRole("status")).not.toHaveText(before!);
    await calculator(page).getByRole("button", { name: "Reset example" }).click();
    await expect(field(page, "Attacker Goliaths")).toHaveValue("60");
    await expect(calculator(page).getByRole("status")).toHaveText(before!);
  });

  test("large numbers never make the page scroll sideways", async ({ page }) => {
    for (const input of await calculator(page).getByRole("textbox").all()) await input.fill("9999999");
    await calculate(page);
    await calculator(page).getByText("Tick by tick").click();
    const overflow = () => document.documentElement.scrollWidth - document.documentElement.clientWidth;
    expect(await page.evaluate(overflow)).toBeLessThanOrEqual(0);
    // A table that is too wide for its panel scrolls inside it instead of being cut off.
    const clipped = await calculator(page)
      .locator("table")
      .evaluateAll(
        (tables) =>
          tables.filter(({ scrollWidth, parentElement: panel }) =>
            scrollWidth > panel!.clientWidth && getComputedStyle(panel!).overflowX !== "auto").length,
      );
    expect(clipped).toBe(0);
  });
});

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  test("the example and its result are there", async ({ page }) => {
    await page.goto("/manual/");
    await expect(calculator(page).getByRole("status")).toContainText("After 5 ticks, the attacker takes");
    // Playwright's text matchers skip <noscript>.
    expect(await page.locator("#battle-calculator noscript").textContent()).toContain("Turn on JavaScript");
  });
});

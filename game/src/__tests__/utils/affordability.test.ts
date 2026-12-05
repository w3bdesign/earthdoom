import {
  buildShortfall,
  canAffordOne,
  canBeOrdered,
  isShortOfResources,
  isUnavailable,
  resourceShortfall,
} from "../../utils/affordability";
import { createMockPaPlayer } from "../../test-utils/players";
import type { Building } from "../../components/features/Construct/types/types";

function createBuilding(overrides: Partial<Building> = {}): Building {
  return {
    buildingId: 1,
    buildingName: "Test Building",
    buildingDescription: "A test building",
    buildingFieldName: "c_crystal",
    buildingETA: 3,
    buildingCost: "100 credits",
    buildingCostCrystal: 100,
    buildingCostTitanium: 50,
    needsFieldName: 0,
    hasInputField: undefined,
    ...overrides,
  };
}

const building = createBuilding();

describe("resourceShortfall", () => {
  it("returns how much of each resource is missing", () => {
    const player = createMockPaPlayer({ crystal: 40, metal: 20 });
    expect(resourceShortfall(player, building)).toEqual({
      credits: 60,
      titanium: 30,
    });
  });

  it("returns zero for resources the player has enough of", () => {
    const player = createMockPaPlayer({ crystal: 500, metal: 20 });
    expect(resourceShortfall(player, building)).toEqual({
      credits: 0,
      titanium: 30,
    });
  });

  it("ignores resources the item doesn't cost", () => {
    const player = createMockPaPlayer({ crystal: 500, metal: 0 });
    const creditsOnly = createBuilding({ buildingCostTitanium: 0 });
    expect(resourceShortfall(player, creditsOnly)).toEqual({
      credits: 0,
      titanium: 0,
    });
  });
});

describe("isShortOfResources", () => {
  it("is true when either resource is short", () => {
    const player = createMockPaPlayer({ crystal: 500, metal: 20 });
    expect(isShortOfResources(player, building)).toBe(true);
  });

  it("is false when both resources are covered", () => {
    const player = createMockPaPlayer({ crystal: 500, metal: 500 });
    expect(isShortOfResources(player, building)).toBe(false);
  });
});

describe("canBeOrdered", () => {
  it("is always true for repeatable items", () => {
    const player = createMockPaPlayer({ c_crystal: 3 });
    expect(canBeOrdered(player, building)).toBe(true);
  });

  it("is true for a one-off item that hasn't been started", () => {
    const player = createMockPaPlayer({ c_crystal: 0 });
    expect(canBeOrdered(player, createBuilding({ needsFieldName: 1 }))).toBe(
      true,
    );
  });

  it("is false for a one-off item that is built or in progress", () => {
    const player = createMockPaPlayer({ c_crystal: 3 });
    expect(canBeOrdered(player, createBuilding({ needsFieldName: 1 }))).toBe(
      false,
    );
  });
});

describe("canAffordOne", () => {
  it("is true when the player can pay for one", () => {
    const player = createMockPaPlayer({ crystal: 100, metal: 50 });
    expect(canAffordOne(player, building)).toBe(true);
  });

  it("is false without undeveloped land when land counts", () => {
    const player = createMockPaPlayer({
      crystal: 100,
      metal: 50,
      ui_roids: 0,
    });
    expect(canAffordOne(player, building, true)).toBe(false);
  });
});

describe("isUnavailable", () => {
  it("is false without a player", () => {
    expect(isUnavailable(undefined, building)).toBe(false);
  });

  it("is true when the player can't pay for an orderable item", () => {
    const player = createMockPaPlayer({ crystal: 0, metal: 0 });
    expect(isUnavailable(player, building)).toBe(true);
  });

  it("is false for items already built or in progress, even if unaffordable", () => {
    const player = createMockPaPlayer({ crystal: 0, metal: 0, c_crystal: 1 });
    expect(isUnavailable(player, createBuilding({ needsFieldName: 1 }))).toBe(
      false,
    );
  });

  it("is false when the player can afford it", () => {
    const player = createMockPaPlayer({ crystal: 5000, metal: 3000 });
    expect(isUnavailable(player, building)).toBe(false);
  });
});

describe("buildShortfall", () => {
  it("returns nothing when the player can afford it", () => {
    expect(
      buildShortfall(true, createMockPaPlayer(), building),
    ).toBeUndefined();
  });

  it("names the missing credits and titanium", () => {
    const player = createMockPaPlayer({ crystal: 40, metal: 20 });
    expect(buildShortfall(false, player, building)).toBe(
      "Need 60 more credits and 30 more titanium",
    );
  });

  it("explains missing land when resources are enough", () => {
    const player = createMockPaPlayer({
      crystal: 1000,
      metal: 1000,
      ui_roids: 0,
    });
    expect(buildShortfall(false, player, building, true)).toBe(
      "No undeveloped land",
    );
  });

  it("falls back to a general message", () => {
    const player = createMockPaPlayer({ crystal: 1000, metal: 1000 });
    expect(buildShortfall(false, player, building)).toBe(
      "You cannot afford this",
    );
  });
  it("needs no credits when an item costs none", () => {
    const player = createMockPaPlayer({ crystal: 0, metal: 0 });
    expect(
      resourceShortfall(
        player,
        createBuilding({ buildingCostCrystal: 0, buildingCostTitanium: 10 }),
      ),
    ).toEqual({ credits: 0, titanium: 10 });
  });
});

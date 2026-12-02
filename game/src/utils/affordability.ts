import type { Building } from "@/components/features/Construct/types/types";
import type { PaPlayerBase } from "@/types/player";

import { canAffordToTrain, formatNumber } from "@/utils/functions";

/** Credits and titanium the player still needs for one of this item (0 when they have enough) */
export function resourceShortfall(
  player: PaPlayerBase,
  building: Building,
): { credits: number; titanium: number } {
  return {
    credits:
      building.buildingCostCrystal > 0
        ? Math.max(0, building.buildingCostCrystal - player.crystal)
        : 0,
    titanium:
      building.buildingCostTitanium > 0
        ? Math.max(0, building.buildingCostTitanium - player.metal)
        : 0,
  };
}

/** True when the player is short of credits or titanium for one of this item */
export function isShortOfResources(
  player: PaPlayerBase,
  building: Building,
): boolean {
  const { credits, titanium } = resourceShortfall(player, building);
  return credits > 0 || titanium > 0;
}

/**
 * True when the item can be ordered now or later: repeatable items always,
 * one-off buildings and research only until they are started.
 */
export function canBeOrdered(
  player: PaPlayerBase,
  building: Building,
): boolean {
  const repeatable =
    building.needsFieldName === 0 || building.needsFieldName === "undefined";
  return repeatable || player[building.buildingFieldName] === 0;
}

/** True when the player can pay for at least one of this item (and has land for it, if needed) */
export function canAffordOne(
  player: PaPlayerBase,
  building: Building,
  considerLand = false,
): boolean {
  return canAffordToTrain(
    [player],
    building.buildingCostCrystal,
    building.buildingCostTitanium,
    1,
    considerLand,
  );
}

/**
 * True when the item could be ordered but the player can't pay for it yet.
 * Built or in-progress items show a status instead, so they are never unavailable.
 */
export function isUnavailable(
  player: PaPlayerBase | undefined,
  building: Building,
  considerLand = false,
): boolean {
  if (!player || !canBeOrdered(player, building)) return false;
  return !canAffordOne(player, building, considerLand);
}

/** Explain why the action can't be taken, e.g. "Need 1,200 more credits" */
export function buildShortfall(
  canAfford: boolean,
  player: PaPlayerBase,
  building: Building,
  considerLand = false,
): string | undefined {
  if (canAfford) return undefined;

  const { credits, titanium } = resourceShortfall(player, building);
  const parts: string[] = [];
  if (credits > 0) parts.push(`${formatNumber(credits)} more credits`);
  if (titanium > 0) parts.push(`${formatNumber(titanium)} more titanium`);

  if (parts.length > 0) return `Need ${parts.join(" and ")}`;
  if (considerLand && player.ui_roids < 1) return "No undeveloped land";
  return "You cannot afford this";
}

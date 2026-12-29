/**
 * Combat rules of the game's ticker: who can fight, how hard they hit and in what order.
 * The damage table and the battle calculator both read this file, so they always agree.
 * Unit keys are the ticker's own column names. Update this file when the ticker changes.
 */

export const ATTACKER_UNITS = ["infinitys", "wraiths", "warfrigs", "destroyers", "scorpions", "astropods"] as const;
export const DEFENDER_UNITS = [...ATTACKER_UNITS, "cobras", "rcannons", "avengers", "lstalkers"] as const;
export const LAND_TYPES = ["titanium", "houses", "undeveloped"] as const;

export type AttackerUnit = (typeof ATTACKER_UNITS)[number];
export type DefenderUnit = (typeof DEFENDER_UNITS)[number];
export type LandType = (typeof LAND_TYPES)[number];

export const UNIT_LABELS: Record<DefenderUnit, { name: string; note?: string }> = {
  infinitys: { name: "Infantry" },
  wraiths: { name: "Shadows" },
  warfrigs: { name: "Goliaths" },
  destroyers: { name: "Hellspawns" },
  scorpions: { name: "Ares" },
  astropods: { name: "Grabbers", note: "Claim land" },
  cobras: { name: "Medusas", note: "Heavy Infantry, block Grabbers" },
  rcannons: { name: "Reaper", note: "Defence" },
  avengers: { name: "Avengers", note: "Defence" },
  lstalkers: { name: "Lucius", note: "Defence" },
};

export const LAND_LABELS: Record<LandType, string> = {
  titanium: "Titanium",
  houses: "Houses",
  undeveloped: "Undeveloped",
};

/** Units that shoot. Grabbers and Medusas never do. */
export const SHOOTERS = [
  "infinitys",
  "wraiths",
  "warfrigs",
  "destroyers",
  "scorpions",
  "rcannons",
  "avengers",
  "lstalkers",
] as const satisfies readonly DefenderUnit[];
export type Shooter = (typeof SHOOTERS)[number];

/**
 * POWER[shooter][target]: target units destroyed by one shooter in one tick. The divisions are kept
 * as the ticker writes them: rounding them first changes how many units are lost.
 */
export const POWER: Record<Shooter, Partial<Record<DefenderUnit, number>>> = {
  infinitys: {
    infinitys: 0.025 / 1.2,
    wraiths: 0.02 / 1.2,
    warfrigs: 0.015 / 1.2,
    astropods: 0.015 / 1.2,
    destroyers: 0.0025 / 1.2,
    scorpions: 0.0035 / 1.2,
    cobras: 0.02 / 1.2,
  },
  wraiths: {
    infinitys: 0.15 / 1.2,
    wraiths: 0.105 / 1.2,
    warfrigs: 0.025 / 1.2,
    astropods: 0.015 / 1.2,
    destroyers: 0.027 / 1.2,
    scorpions: 0.025 / 1.2,
    cobras: 0.005 / 1.2,
    lstalkers: 0.07 / 1.2,
  },
  warfrigs: {
    infinitys: 1.6 / 1.2,
    wraiths: 1.2 / 1.2,
    warfrigs: 0.05 / 1.2,
    astropods: 0.055 / 1.2,
    destroyers: 0.025 / 1.2,
    scorpions: 0.025 / 1.2,
    cobras: 0.015 / 1.2,
    rcannons: 0.35 / 1.2,
  },
  destroyers: {
    infinitys: 0.8 / 1.2,
    wraiths: 0.31 / 1.2,
    warfrigs: 0.3 / 1.2,
    astropods: 0.11 / 1.2,
    destroyers: 0.05 / 1.2,
    scorpions: 0.04 / 1.2,
    cobras: 0.25 / 1.2,
    avengers: 0.55 / 1.2,
  },
  scorpions: {
    infinitys: 3.0 / 1.2,
    wraiths: 2.35 / 1.2,
    warfrigs: 0.125 / 1.2,
    astropods: 0.135 / 1.2,
    destroyers: 0.18 / 1.2,
    scorpions: 0.05 / 1.2,
    cobras: 1.0 / 1.2,
  },
  rcannons: { infinitys: 0.07, astropods: 0.06 },
  avengers: { wraiths: 0.1, warfrigs: 0.07 },
  lstalkers: { destroyers: 0.08, scorpions: 0.1 },
};

/** Quirk of the ticker: attacking Shadows hit Hellspawns as hard as they hit Infantry. */
export const ATTACKING_SHADOWS_VS_HELLSPAWNS = POWER.wraiths.infinitys!;

export type Volley<Target> = { shooter: Shooter; target: Target; power: number };

const volleys = <Target extends DefenderUnit>(shooters: readonly Shooter[], targets: readonly Target[]) =>
  shooters.flatMap((shooter) =>
    targets.flatMap((target): Volley<Target>[] => {
      const power = POWER[shooter][target];
      return power === undefined ? [] : [{ shooter, target, power }];
    }),
  );

/**
 * Both sides fire everything they had when the tick began. The order only decides which volley
 * finishes off a unit, and so how much salvage it leaves.
 */
export const DEFENDER_VOLLEYS = volleys(
  ["rcannons", "avengers", "lstalkers", "infinitys", "wraiths", "warfrigs", "destroyers", "scorpions"],
  ATTACKER_UNITS,
);

export const ATTACKER_VOLLEYS = volleys(
  ["infinitys", "wraiths", "warfrigs", "destroyers", "scorpions"],
  DEFENDER_UNITS,
).map((volley) =>
  volley.shooter === "wraiths" && volley.target === "destroyers"
    ? { ...volley, power: ATTACKING_SHADOWS_VS_HELLSPAWNS }
    : volley,
);

type SalvageRule = { perUnit: number; bonus: readonly [min: number, max: number] };

/**
 * What the defender recovers per destroyed attacking unit, plus a random bonus for every volley
 * that does damage. Destroyed Hellspawns leave nothing.
 */
export const SALVAGE: Partial<Record<AttackerUnit, { credits: SalvageRule; titanium?: SalvageRule }>> = {
  infinitys: { credits: { perUnit: 30, bonus: [1, 10] } },
  wraiths: { credits: { perUnit: 50, bonus: [1, 10] }, titanium: { perUnit: 50, bonus: [1, 20] } },
  warfrigs: { credits: { perUnit: 300, bonus: [1, 50] }, titanium: { perUnit: 250, bonus: [1, 50] } },
  astropods: { credits: { perUnit: 250, bonus: [1, 50] }, titanium: { perUnit: 250, bonus: [1, 50] } },
  scorpions: { credits: { perUnit: 300, bonus: [1, 50] }, titanium: { perUnit: 250, bonus: [1, 50] } },
};

/** A battle takes at most this share of each type of land per tick. */
export const LAND_SHARE = 0.1;
export const MAX_TICKS = 5;

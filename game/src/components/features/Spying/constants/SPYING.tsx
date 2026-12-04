export const SPYING = [
  {
    /* Building data */
    buildingId: 1,
    buildingName: "Scout",
    buildingDescription:
      "Scout for undeveloped land. Land is required to build houses and titanium mines to increase your income.",
    buildingFieldName: "ui_roids",
    buildingETA: 0,
    buildingCost: "500c",
    buildingCostCrystal: 500,
    buildingCostTitanium: 0,
    /* Extra rendering checks */
    needsFieldName: 0,
    hasInputField: 1,
  },
];

/**
 * Infiltration scans from the original spying.php. They cost energy and show
 * what another player has. The server reads this same table, so the price and
 * research requirement can't be set by the client.
 */
export const INFILTRATION = {
  basic: {
    name: "Basic infiltration",
    description:
      "Score, resources, land, sleep mode and total BDU and unit counts.",
    energy: 1000,
  },
  unit: {
    name: "Unit infiltration",
    description: "The number of each unit type, in the squad and at base.",
    energy: 1500,
    requires: "r_uscan",
  },
  bdu: {
    name: "BDU infiltration",
    description: "The number of each Base Defence Unit.",
    energy: 3000,
    requires: "r_oscan",
  },
} as const satisfies Record<
  string,
  { name: string; description: string; energy: number; requires?: string }
>;

export type InfiltrationType = keyof typeof INFILTRATION;

export const INFILTRATION_TYPES = Object.keys(INFILTRATION) as [
  InfiltrationType,
  ...InfiltrationType[],
];

/** Display names for unit infiltration rows */
export const UNIT_LABELS = {
  infinitys: "Light infantry",
  wraiths: "Shadow",
  warfrigs: "Goliaths",
  destroyers: "Hellspawns",
  cobras: "Heavy Infantry",
  astropods: "Grabber",
  scorpions: "Ares",
} as const;

/** Display names for BDU infiltration rows */
export const BDU_LABELS = {
  rcannons: "Reaper",
  avengers: "Avengers",
  lstalkers: "Lucius",
} as const;

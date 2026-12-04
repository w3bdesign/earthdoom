/** Energy spent per ship when attacking (defending is free) */
export const ENERGY_PER_SHIP = 9;

export const ENERGY = [
  {
    buildingId: 1,
    buildingName: "Power plant",
    buildingDescription:
      "Power plants are used to generate energy. Energy is used to power your base and units.",
    buildingFieldName: "sats",
    buildingRequirement: "r_energy",
    buildingETA: 10,
    buildingCost: "9500t",
    buildingCostCrystal: 0,
    buildingCostTitanium: 9500,
    /* Extra rendering checks */
    needsFieldName: 0,
    hasInputField: 1,
  },
];

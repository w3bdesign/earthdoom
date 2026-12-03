import { z } from "zod";

/** Input for queries keyed by a player's nick. */
export const nickInput = z.object({ nick: z.string() });

/** Cost and ETA fields shared by the build, research and spying mutations. */
export const buildingCostInput = {
  buildingCostCrystal: z.number(),
  buildingCostTitanium: z.number(),
  buildingETA: z.number(),
};

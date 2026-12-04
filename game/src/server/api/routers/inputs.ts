import { z } from "zod";

/** Input for queries keyed by a player's nick. */
export const nickInput = z.object({ nick: z.string() });

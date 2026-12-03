import { z } from "zod";

import { createTRPCRouter, privateProcedure } from "@/server/api/trpc";

import { calculateLand } from "@/utils/functions";

import { buildingCostInput } from "./inputs";
import { requireOwnPlayerId } from "./ownership";

/** Allowed dynamic field names for spying/energy on PaUsers */
const spyingFields = ["ui_roids", "sats"] as const;

export const paSpyingRouter = createTRPCRouter({
  // TODO Add support for more spying options
  spyingInitiate: privateProcedure
    .input(
      z.object({
        buildingFieldName: z.enum(spyingFields),
        ...buildingCostInput,
        unitAmount: z.number().optional(),
        spyingType: z.enum(["land"]).optional(), // TODO Add more types and make it required
      }),
    )

    .mutation(async ({ ctx, input }) => {
      const { buildingFieldName, buildingCostCrystal, unitAmount } = input;

      const playerId = await requireOwnPlayerId(ctx);

      const unitAmountDefault = unitAmount || 0;

      const landFound = calculateLand(unitAmountDefault);

      return await ctx.prisma.paUsers.update({
        where: {
          id: playerId,
        },
        data: {
          [buildingFieldName]: {
            increment: unitAmount,
          },

          crystal: { decrement: buildingCostCrystal * unitAmountDefault },
          ui_roids: { increment: landFound },
        },
      });
    }),
});

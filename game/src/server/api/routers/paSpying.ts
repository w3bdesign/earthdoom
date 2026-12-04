import { z } from "zod";
import { TRPCError } from "@trpc/server";

import { createTRPCRouter, privateProcedure } from "@/server/api/trpc";

import { calculateLand } from "@/utils/functions";

import { SPYING_CATALOG } from "./catalog";
import { requireOwnPlayerId } from "./ownership";
import { assertCanAfford, chargePlayer, orderAmount, priceOf } from "./orders";

/** Allowed dynamic field names for spying/energy on PaUsers */
const spyingFields = ["ui_roids", "sats"] as const;

export const paSpyingRouter = createTRPCRouter({
  // TODO Add support for more spying options
  spyingInitiate: privateProcedure
    .input(
      z.object({
        buildingFieldName: z.enum(spyingFields),
        unitAmount: orderAmount,
        spyingType: z.enum(["land"]).optional(), // TODO Add more types and make it required
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { buildingFieldName: field, unitAmount } = input;
      const item = priceOf(SPYING_CATALOG, field);
      const playerId = await requireOwnPlayerId(ctx);

      const player = await ctx.prisma.paUsers.findUniqueOrThrow({
        where: { id: playerId },
      });
      const requirement = item.requires as keyof typeof player | undefined;
      if (requirement && player[requirement] !== 1) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Required research is not finished",
        });
      }

      const crystal = item.crystal * unitAmount;
      const titanium = item.titanium * unitAmount;
      assertCanAfford(player, crystal, titanium);

      // Scouts find land; power plants are just bought
      const increment =
        field === "ui_roids" ? calculateLand(unitAmount) : unitAmount;

      return await chargePlayer(ctx.prisma, {
        id: playerId,
        crystal,
        titanium,
        data: { [field]: { increment } },
      });
    }),
});

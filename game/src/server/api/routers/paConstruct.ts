import { z } from "zod";
import { TRPCError } from "@trpc/server";

import { createTRPCRouter, privateProcedure } from "@/server/api/trpc";

import { CONSTRUCT_CATALOG, LAND_CATALOG } from "./catalog";
import { requireOwnPlayerId } from "./ownership";
import { assertCanAfford, chargePlayer, orderAmount, priceOf } from "./orders";

/** Allowed dynamic field names for construction on PaConstruct */
const constructFields = [
  "c_crystal",
  "c_metal",
  "c_airport",
  "c_abase",
  "c_wstation",
  "c_amp1",
  "c_amp2",
  "c_warfactory",
  "c_destfact",
  "c_scorpfact",
  "c_energy",
  "c_odg",
] as const;

/** Allowed dynamic field names for land development on PaUsers */
const developLandFields = ["asteroid_crystal", "asteroid_metal"] as const;

export const paConstructRouter = createTRPCRouter({
  constructBuilding: privateProcedure
    .input(z.object({ buildingFieldName: z.enum(constructFields) }))
    .mutation(async ({ ctx, input }) => {
      const field = input.buildingFieldName;
      const item = priceOf(CONSTRUCT_CATALOG, field);
      const playerId = await requireOwnPlayerId(ctx);

      const player = await ctx.prisma.paUsers.findUniqueOrThrow({
        where: { id: playerId },
        include: { construction: true },
      });
      const construction = player.construction;
      if (!construction) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: `No PaConstruct found for player`,
        });
      }
      if (construction[field] !== 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Already built or in progress",
        });
      }
      assertCanAfford(player, item.crystal, item.titanium);

      // Charge and start the building together: if either step loses a race
      // (e.g. a double click) the whole order is rolled back
      return await ctx.prisma.$transaction(async (tx) => {
        const charged = await chargePlayer(tx, {
          id: playerId,
          crystal: item.crystal,
          titanium: item.titanium,
        });
        const { count } = await tx.paConstruct.updateMany({
          where: { id: construction.id, [field]: 0 },
          data: { [field]: item.eta },
        });
        if (count === 0) {
          throw new TRPCError({
            code: "CONFLICT",
            message: "Already built or in progress",
          });
        }
        return charged;
      });
    }),

  developLand: privateProcedure
    .input(
      z.object({
        buildingFieldName: z.enum(developLandFields),
        unitAmount: orderAmount,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { buildingFieldName: field, unitAmount } = input;
      const item = priceOf(LAND_CATALOG, field);
      const playerId = await requireOwnPlayerId(ctx);

      const player = await ctx.prisma.paUsers.findUniqueOrThrow({
        where: { id: playerId },
      });
      if (player.ui_roids < unitAmount) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Not enough land",
        });
      }
      const crystal = item.crystal * unitAmount;
      const titanium = item.titanium * unitAmount;
      assertCanAfford(player, crystal, titanium);

      return await chargePlayer(ctx.prisma, {
        id: playerId,
        crystal,
        titanium,
        where: { ui_roids: { gte: unitAmount } },
        data: {
          [field]: { increment: unitAmount },
          ui_roids: { decrement: unitAmount },
        },
      });
    }),
});

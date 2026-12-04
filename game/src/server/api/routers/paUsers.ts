import { z } from "zod";
import { TRPCError } from "@trpc/server";
import type { PrismaClient } from "@/generated/prisma/client";

import { createTRPCRouter, privateProcedure } from "@/server/api/trpc";

import { buildingCostInput } from "./inputs";
import { requireOwnPlayerId } from "./ownership";

/** Allowed dynamic field names for research on PaUsers */
const researchFields = [
  "r_imcrystal",
  "r_immetal",
  "r_energy",
  "r_aaircraft",
  "r_tbeam",
  "r_uscan",
  "r_oscan",
  "r_odg",
] as const;

/** Allowed dynamic field names for unit production on PaUsers */
const productionFields = [
  "p_infinitys",
  "p_wraiths",
  "p_cobras",
  "p_warfrigs",
  "p_astropods",
  "p_destroyers",
  "p_rcannons",
  "p_avengers",
  "p_lstalkers",
  "p_scorpions",
  "p_missiles",
] as const;

/** Allowed dynamic ETA field names for unit production on PaUsers */
const productionETAFields = [
  "p_infinitys_eta",
  "p_wraiths_eta",
  "p_cobras_eta",
  "p_warfrigs_eta",
  "p_astropods_eta",
  "p_destroyers_eta",
  "p_rcannons_eta",
  "p_avengers_eta",
  "p_lstalkers_eta",
  "p_scorpions_eta",
  "p_missiles_eta",
] as const;

/**
 * Lists the fleets heading for `nick`, one line each, as shown in the overview's
 * incoming panel. Friendly fleets are defending them, hostile ones attacking.
 */
const describeIncomingFleets = async (
  prisma: PrismaClient,
  nick: string,
  label: "Friendly" | "Hostile",
) => {
  const user = await prisma.paUsers.findUnique({
    where: { nick },
    select: { id: true },
  });
  // Without this guard `def`/`war: undefined` would drop the filter and match everyone.
  if (!user) return "";

  const fleets = await prisma.paUsers.findMany({
    where: label === "Friendly" ? { def: user.id } : { war: user.id },
  });

  return fleets
    .map((fleet) => {
      const ships =
        fleet.astropods +
        fleet.infinitys +
        fleet.wraiths +
        fleet.warfrigs +
        fleet.destroyers +
        fleet.scorpions;
      const rawEta = label === "Friendly" ? fleet.defeta : fleet.wareta;
      const eta = rawEta >= 5 ? rawEta - 5 : 0;
      return `${label} incoming fleet of ${ships} units: ${fleet.nick} #${fleet.id} (ETA: ${eta} ticks)`;
    })
    .join("\n \n");
};

export const paUsersRouter = createTRPCRouter({
  createPlayer: privateProcedure
    .input(z.object({ nick: z.string() }))
    .mutation(async ({ ctx, input }) => {
      const timestamp = new Date().toISOString();

      console.log("[CreatePlayer] Starting player creation", {
        timestamp,
        requestedNick: input.nick,
        authenticatedUsername: ctx.username,
        userId: ctx.userId,
      });

      if (input.nick !== ctx.username) {
        const error = {
          timestamp,
          code: "FORBIDDEN",
          message: "Nick mismatch",
          requestedNick: input.nick,
          authenticatedUsername: ctx.username,
        };
        console.error("[CreatePlayer] FORBIDDEN - Nick mismatch", error);

        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Nick must match your authenticated username",
        });
      }

      try {
        // Check if player already exists
        const existingPlayer = await ctx.prisma.paUsers.findUnique({
          where: { nick: input.nick },
        });

        if (existingPlayer) {
          console.warn("[CreatePlayer] Player already exists", {
            timestamp,
            nick: input.nick,
            playerId: existingPlayer.id,
            userId: ctx.userId,
          });

          throw new TRPCError({
            code: "CONFLICT",
            message: "Player with this username already exists",
          });
        }

        const newPlayer = await ctx.prisma.paUsers.create({
          data: {
            nick: input.nick,
            construction: { create: {} },
          },
          include: { construction: true },
        });

        console.log("[CreatePlayer] SUCCESS - Player created", {
          timestamp,
          nick: input.nick,
          playerId: newPlayer.id,
          userId: ctx.userId,
          constructionId: newPlayer.construction?.id,
        });

        return newPlayer;
      } catch (error) {
        // If it's already a TRPCError, re-throw it
        if (error instanceof TRPCError) {
          throw error;
        }

        // Log the unexpected error with full details
        console.error("[CreatePlayer] FAILED - Unexpected error", {
          timestamp,
          nick: input.nick,
          userId: ctx.userId,
          error: error instanceof Error ? error.message : String(error),
          stack: error instanceof Error ? error.stack : undefined,
          errorType: error?.constructor?.name,
        });

        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message:
            "Failed to create player. Please try again or contact support.",
          cause: error,
        });
      }
    }),

  getAll: privateProcedure.query(async ({ ctx }) => {
    // Batch-update all ranks in a single query using ROW_NUMBER()
    await ctx.prisma.$executeRaw`
      UPDATE "PaUsers" SET rank = ranked.new_rank
      FROM (
        SELECT id, ROW_NUMBER() OVER (ORDER BY score DESC) AS new_rank
        FROM "PaUsers"
      ) AS ranked
      WHERE "PaUsers".id = ranked.id
    `;

    return await ctx.prisma.paUsers.findMany({
      orderBy: { rank: "asc" },
    });
  }),
  getResourceOverview: privateProcedure
    .input(z.object({ nick: z.string() }))
    .query(async ({ ctx, input }) => {
      return await ctx.prisma.paUsers.findUnique({
        where: { nick: input.nick },
        select: {
          id: true,
          metal: true,
          crystal: true,
          energy: true,
          civilians: true,
          asteroid_crystal: true,
          asteroid_metal: true,
          score: true,
          rank: true,
          nick: true,
          newbie: true,
        },
      });
    }),
  getAttackedPlayer: privateProcedure
    .input(z.object({ Warid: z.number() }))
    .query(async ({ ctx, input }) => {
      return await ctx.prisma.paUsers.findUnique({
        where: { id: input.Warid },
        select: { id: true, nick: true },
      });
    }),
  getDefendedPlayer: privateProcedure
    .input(z.object({ Defid: z.number() }))
    .query(async ({ ctx, input }) => {
      return await ctx.prisma.paUsers.findUnique({
        where: { id: input.Defid },
        select: { id: true, nick: true },
      });
    }),
  getPlayerByNick: privateProcedure
    .input(z.object({ nick: z.string() }))
    .query(async ({ ctx, input }) => {
      // Single query: fetch the player with their construction relation
      const result = await ctx.prisma.paUsers.findUnique({
        where: { nick: input.nick },
        include: { construction: true },
      });

      if (!result) {
        return null;
      }

      // Destructure out the nested relation to flatten
      const { construction, ...player } = result;

      // If player has no paConstructId, create a new PaConstruct and link it
      if (!player.paConstructId || !construction) {
        const newConstruct = await ctx.prisma.paConstruct.create({
          data: {},
        });

        await ctx.prisma.paUsers.update({
          where: { id: player.id },
          data: { paConstructId: newConstruct.id },
        });

        return { ...newConstruct, ...player, id: player.id };
      }

      return { ...construction, ...player, id: player.id };
    }),
  getFriendlies: privateProcedure
    .input(z.object({ nick: z.string() }))
    .query(async ({ ctx, input }) => {
      return {
        defenders: await describeIncomingFleets(
          ctx.prisma,
          input.nick,
          "Friendly",
        ),
      };
    }),
  getHostiles: privateProcedure
    .input(z.object({ nick: z.string() }))
    .query(async ({ ctx, input }) => {
      return {
        hostiles: await describeIncomingFleets(
          ctx.prisma,
          input.nick,
          "Hostile",
        ),
      };
    }),

  getContinentIncoming: privateProcedure
    .input(z.object({ nick: z.string() }))
    .query(async ({ ctx, input }) => {
      const user = await ctx.prisma.paUsers.findUnique({
        where: { nick: input.nick },
        select: { id: true, x: true },
      });
      // Without this guard `motd: undefined` would drop the filter and match everyone.
      if (!user) return { hostiles: "", friendly: "" };

      const hostiles = await ctx.prisma.paUsers.findMany({
        where: {
          motd: user.x,
          war: { gt: 0 },
        },
        select: { war: true, wareta: true, nick: true, id: true },
      });

      const friendly = await ctx.prisma.paUsers.findMany({
        where: {
          motd: user.x,
          def: { gt: 0 },
        },
        select: { def: true, defeta: true, nick: true, id: true },
      });

      const hostileFleets = hostiles.map((hostile) => {
        const eta = hostile.wareta >= 5 ? hostile.wareta - 5 : 0;
        return `Continent incoming fleet: ${hostile.nick} is attacking #${hostile.war} (ETA: ${eta})`;
      });

      const friendlyFleets = friendly.map((friendly) => {
        const eta = friendly.defeta >= 10 ? friendly.defeta - 10 : 0;
        return `Continent incoming fleet: ${friendly.nick} is defending #${friendly.def} (ETA: ${eta})`;
      });

      return {
        hostiles: hostileFleets.join("\n"),
        friendly: friendlyFleets.join("\n"),
      };
    }),

  researchBuilding: privateProcedure
    .input(
      z.object({
        buildingFieldName: z.enum(researchFields),
        ...buildingCostInput,
      }),
    )

    .mutation(async ({ ctx, input }) => {
      const {
        buildingFieldName,
        buildingCostCrystal,
        buildingCostTitanium,
        buildingETA,
      } = input;

      const playerId = await requireOwnPlayerId(ctx);

      return await ctx.prisma.paUsers.update({
        where: { id: playerId },
        data: {
          [buildingFieldName]: buildingETA,
          crystal: { decrement: buildingCostCrystal },
          metal: { decrement: buildingCostTitanium },
        },
      });
    }),

  // TODO Combine constructBuilding, produceUnit and researchBuilding into one?

  produceUnit: privateProcedure
    .input(
      z.object({
        buildingFieldName: z.enum(productionFields),
        buildingFieldNameETA: z.enum(productionETAFields),
        ...buildingCostInput,
        unitAmount: z.number(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const {
        buildingFieldName,
        buildingFieldNameETA,
        buildingCostCrystal,
        buildingCostTitanium,
        unitAmount,
        buildingETA,
      } = input;

      const playerId = await requireOwnPlayerId(ctx);

      const data = await ctx.prisma.paUsers.update({
        where: { id: playerId },
        data: {
          [buildingFieldName]: {
            increment: unitAmount,
          },
          [buildingFieldNameETA]: buildingETA,
          crystal: { decrement: buildingCostCrystal * unitAmount },
          metal: { decrement: buildingCostTitanium * unitAmount },
        },
      });

      return data;
    }),
});

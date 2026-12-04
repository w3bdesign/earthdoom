import { z } from "zod";
import { TRPCError } from "@trpc/server";
import type { PrismaClient } from "@/generated/prisma/client";

import { createTRPCRouter, privateProcedure } from "@/server/api/trpc";

import { PRODUCTION_CATALOG, RESEARCH_CATALOG } from "./catalog";
import { assertOwnNick, requireOwnPlayerId } from "./ownership";
import { assertCanAfford, chargePlayer, orderAmount, priceOf } from "./orders";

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

/** What any player may see about any other player */
const PUBLIC_PLAYER_FIELDS = {
  id: true,
  nick: true,
  tag: true,
  score: true,
  size: true,
  rank: true,
  newbie: true,
  x: true,
  y: true,
  commander: true,
  timer: true,
} as const;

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
        AND "PaUsers".rank IS DISTINCT FROM ranked.new_rank
    `;

    // Only the public profile the ranking and country lists show: every row
    // here is another player's, so never their resources, fleet or research
    return await ctx.prisma.paUsers.findMany({
      orderBy: { rank: "asc" },
      select: PUBLIC_PLAYER_FIELDS,
    });
  }),
  getResourceOverview: privateProcedure
    .input(z.object({ nick: z.string() }))
    .query(async ({ ctx, input }) => {
      assertOwnNick(ctx, input.nick);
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
      assertOwnNick(ctx, input.nick);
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
      assertOwnNick(ctx, input.nick);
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
      assertOwnNick(ctx, input.nick);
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
      assertOwnNick(ctx, input.nick);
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
    .input(z.object({ buildingFieldName: z.enum(researchFields) }))
    .mutation(async ({ ctx, input }) => {
      const field = input.buildingFieldName;
      const item = priceOf(RESEARCH_CATALOG, field);
      const playerId = await requireOwnPlayerId(ctx);

      const player = await ctx.prisma.paUsers.findUniqueOrThrow({
        where: { id: playerId },
      });
      if (player[field] !== 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Already researched or in progress",
        });
      }
      assertCanAfford(player, item.crystal, item.titanium);

      return await chargePlayer(ctx.prisma, {
        id: playerId,
        crystal: item.crystal,
        titanium: item.titanium,
        where: { [field]: 0 },
        data: { [field]: item.eta },
      });
    }),

  // TODO Combine constructBuilding, produceUnit and researchBuilding into one?

  produceUnit: privateProcedure
    .input(
      z.object({
        buildingFieldName: z.enum(productionFields),
        unitAmount: orderAmount,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { buildingFieldName: field, unitAmount } = input;
      const item = priceOf(PRODUCTION_CATALOG, field);
      const playerId = await requireOwnPlayerId(ctx);

      const player = await ctx.prisma.paUsers.findUniqueOrThrow({
        where: { id: playerId },
        include: { construction: true },
      });
      const requirement = item.requires as
        | keyof NonNullable<typeof player.construction>
        | undefined;
      if (requirement && player.construction?.[requirement] !== 1) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Required building is not finished",
        });
      }
      if (player[field] !== 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Already training this unit",
        });
      }

      const crystal = item.crystal * unitAmount;
      const titanium = item.titanium * unitAmount;
      assertCanAfford(player, crystal, titanium);

      return await chargePlayer(ctx.prisma, {
        id: playerId,
        crystal,
        titanium,
        where: { [field]: 0 },
        data: {
          [field]: unitAmount,
          ...(item.etaField ? { [item.etaField]: item.eta } : {}),
        },
      });
    }),
});

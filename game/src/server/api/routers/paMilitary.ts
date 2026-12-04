import { z } from "zod";
import { TRPCError } from "@trpc/server";

import { createTRPCRouter, privateProcedure } from "@/server/api/trpc";
import { SHIP_FIELDS, baseField, getShipCount } from "@/utils/functions";
import type { PaPlayerBase } from "@/types/player";

import { ENERGY_PER_SHIP } from "./catalog";
import { requireOwnPlayerId } from "./ownership";

/** The news item the targeted player gets when a fleet is sent their way */
const incomingFleetNews = (
  mode: "attack" | "defend",
  senderNick: string,
  sentTo: number,
) => ({
  time: Math.floor(Date.now() / 1000),
  sentTo,
  ...(mode === "attack"
    ? {
        news: `${senderNick} is attacking you, ETA 30 mins`,
        header: "Incoming hostile fleet",
      }
    : {
        news: `${senderNick} is defending you, ETA 25 mins`,
        header: "Incoming defending fleet",
      }),
});

/** Ships to move: any positive count that fits the Int column; the update checks the player has them */
const transferAmount = z.number().int().positive().max(2_147_483_647);

export const paMilitaryRouter = createTRPCRouter({
  militaryAction: privateProcedure
    .input(
      z.object({
        target: z.string(),
        mode: z.enum(["attack", "defend"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { target, mode } = input;
      const playerId = await requireOwnPlayerId(ctx);

      const player = await ctx.prisma.paUsers.findUniqueOrThrow({
        where: { id: playerId },
      });

      const targetPlayer = await ctx.prisma.paUsers.findUnique({
        where: { nick: target },
        select: { id: true },
      });

      if (!targetPlayer) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: `Target player "${target}" not found`,
        });
      }
      if (targetPlayer.id === playerId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "You can not target yourself",
        });
      }
      if (player.war !== 0 || player.def !== 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Your fleet is already away",
        });
      }

      const shipCount = getShipCount(player as PaPlayerBase);
      if (shipCount === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "You have no ships",
        });
      }

      // Attacking costs energy per ship; defending is free
      const energyCost = mode === "attack" ? ENERGY_PER_SHIP * shipCount : 0;
      if (player.energy < energyCost) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Not enough energy",
        });
      }

      // Conditional update: a second request racing this one finds the fleet gone
      const { count } = await ctx.prisma.paUsers.updateMany({
        where: {
          id: playerId,
          war: 0,
          def: 0,
          energy: { gte: energyCost },
        },
        data: {
          [mode === "attack" ? "war" : "def"]: targetPlayer.id,
          wareta: 30,
          ...(energyCost > 0 ? { energy: { decrement: energyCost } } : {}),
        },
      });
      if (count === 0) {
        throw new TRPCError({
          code: "CONFLICT",
          message: "Your fleet is already away",
        });
      }

      // Written here, not by the client, so nobody can forge fleet reports
      await ctx.prisma.paNews.create({
        data: incomingFleetNews(mode, player.nick, targetPlayer.id),
      });

      return await ctx.prisma.paUsers.findUniqueOrThrow({
        where: { id: playerId },
      });
    }),

  /** Moves ships between the squad (sent on missions) and base (stays home) */
  transferUnits: privateProcedure
    .input(
      z.object({
        unit: z.enum(SHIP_FIELDS),
        amount: transferAmount,
        direction: z.enum(["toBase", "toSquad"]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { unit, amount, direction } = input;
      const playerId = await requireOwnPlayerId(ctx);

      const [from, to] =
        direction === "toBase"
          ? [unit, baseField(unit)]
          : [baseField(unit), unit];

      const player = await ctx.prisma.paUsers.findUniqueOrThrow({
        where: { id: playerId },
      });
      if (player.war !== 0 || player.def !== 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Your fleet is away",
        });
      }

      // Conditional update: the units must still be there when the row is written
      const { count } = await ctx.prisma.paUsers.updateMany({
        where: { id: playerId, war: 0, def: 0, [from]: { gte: amount } },
        data: {
          [from]: { decrement: amount },
          [to]: { increment: amount },
        },
      });
      if (count === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Not enough units",
        });
      }

      return await ctx.prisma.paUsers.findUniqueOrThrow({
        where: { id: playerId },
      });
    }),

  retreatTroops: privateProcedure.mutation(async ({ ctx }) => {
    const playerId = await requireOwnPlayerId(ctx);

    const { count } = await ctx.prisma.paUsers.updateMany({
      where: { id: playerId, war: { gt: 0 } },
      data: { war: -1 },
    });
    if (count === 0) {
      throw new TRPCError({
        code: "BAD_REQUEST",
        message: "No attacking fleet to retreat",
      });
    }

    return await ctx.prisma.paUsers.findUniqueOrThrow({
      where: { id: playerId },
    });
  }),
});

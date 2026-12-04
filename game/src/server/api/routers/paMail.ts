import { createTRPCRouter, privateProcedure } from "@/server/api/trpc";
import { TRPCError } from "@trpc/server";

import { z } from "zod";

import type { PrismaClient } from "@/generated/prisma/client";

import { nickInput } from "./inputs";
import { findOwnPlayerIdFor, getOwnPlayerId } from "./ownership";

type NickCtx = { prisma: Pick<PrismaClient, "paUsers"> };

/**
 * Maps player ids to nicks. `relationMode = "prisma"` gives PaMail no relation
 * to PaUsers, so names are looked up in one extra query instead of a join.
 */
const nicksById = async (ctx: NickCtx, ids: number[]) => {
  const unique = [...new Set(ids)].filter((id) => id > 0);
  if (unique.length === 0) return new Map<number, string>();
  const players = await ctx.prisma.paUsers.findMany({
    where: { id: { in: unique } },
    select: { id: true, nick: true },
  });
  return new Map(players.map((player) => [player.id, player.nick]));
};

/** Shown when a mail predates `sentFrom` (0) or the player no longer exists */
const UNKNOWN_NICK = "Unknown";

export const paMailRouter = createTRPCRouter({
  getUnseenMailByUserId: privateProcedure
    .input(nickInput)
    .query(async ({ ctx, input }) => {
      const userId = await findOwnPlayerIdFor(ctx, input.nick);

      // No player yet (e.g. right after sign-up): there is no mailbox. Without
      // this guard `sentTo: undefined` would drop the filter and match everyone.
      if (userId === null) return { email: [] };

      const mails = await ctx.prisma.paMail.findMany({
        where: {
          sentTo: userId,
          seen: 0,
        },
        orderBy: { time: "desc" },
        take: 10,
      });

      return { email: mails };
    }),
  getAllMailByNick: privateProcedure
    .input(nickInput)
    .query(async ({ ctx, input }) => {
      const userId = await findOwnPlayerIdFor(ctx, input.nick);

      if (userId === null) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: `Player "${input.nick}" not found`,
        });
      }

      const mail = await ctx.prisma.paMail.findMany({
        where: {
          sentTo: userId,
        },
        orderBy: { time: "desc" },
      });

      const senders = await nicksById(
        ctx,
        mail.map((item) => item.sentFrom),
      );

      return {
        mail: mail.map((item) => ({
          ...item,
          fromNick: senders.get(item.sentFrom) ?? UNKNOWN_NICK,
        })),
      };
    }),
  getSentMailByNick: privateProcedure
    .input(nickInput)
    .query(async ({ ctx, input }) => {
      const userId = await findOwnPlayerIdFor(ctx, input.nick);

      // No player yet: nothing sent. Without this guard `sentFrom: undefined`
      // would drop the filter and return every player's mail.
      if (userId === null) return { mail: [] };

      const mail = await ctx.prisma.paMail.findMany({
        where: { sentFrom: userId },
        orderBy: { time: "desc" },
      });

      const recipients = await nicksById(
        ctx,
        mail.map((item) => item.sentTo),
      );

      return {
        mail: mail.map((item) => ({
          ...item,
          toNick: recipients.get(item.sentTo) ?? UNKNOWN_NICK,
        })),
      };
    }),

  sendMail: privateProcedure
    .input(
      z.object({
        nick: z.string(),
        news: z.string().trim().min(1).max(5000),
        header: z.string().trim().min(1).max(200),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const senderId = await getOwnPlayerId(ctx);
      const user = await ctx.prisma.paUsers.findUnique({
        where: { nick: input.nick },
        select: { id: true },
      });

      if (!user) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: `Recipient "${input.nick}" not found`,
        });
      }

      const mail = await ctx.prisma.paMail.create({
        data: {
          time: Math.floor(Date.now() / 1000),
          sentTo: user.id,
          sentFrom: senderId,
          news: input.news,
          header: input.header,
        },
      });

      return { mail };
    }),

  deleteEmail: privateProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const owner = await getOwnPlayerId(ctx);
      const { count } = await ctx.prisma.paMail.deleteMany({
        where: { id: input.id, sentTo: owner },
      });
      if (count === 0) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Mail not found" });
      }
      return { count };
    }),
  markAsSeen: privateProcedure
    .input(z.object({ sentTo: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const { sentTo } = input;
      const owner = await getOwnPlayerId(ctx);
      if (sentTo !== owner) {
        throw new TRPCError({ code: "FORBIDDEN", message: "Not your mailbox" });
      }

      return await ctx.prisma.paMail.updateMany({
        where: {
          sentTo,
          seen: 0,
        },
        data: { seen: 1 },
      });
    }),
});

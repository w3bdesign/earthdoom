import { createTRPCRouter, privateProcedure } from "@/server/api/trpc";
import { TRPCError } from "@trpc/server";

import { z } from "zod";

import { assertOwnNick, getOwnPlayerId } from "./ownership";

export const paMailRouter = createTRPCRouter({
  getUnseenMailByUserId: privateProcedure
    .input(z.object({ nick: z.string() }))
    .query(async ({ ctx, input }) => {
      assertOwnNick(ctx, input.nick);
      const user = await ctx.prisma.paUsers.findUnique({
        where: { nick: input.nick },
        select: { id: true },
      });

      // No player yet (e.g. right after sign-up): there is no mailbox. Without
      // this guard `sentTo: undefined` would drop the filter and match everyone.
      if (!user) return { email: [] };

      const mails = await ctx.prisma.paMail.findMany({
        where: {
          sentTo: user.id,
          seen: 0,
        },
        orderBy: { time: "desc" },
        take: 10,
      });

      return { email: mails };
    }),
  getAllMailByNick: privateProcedure
    .input(z.object({ nick: z.string() }))
    .query(async ({ ctx, input }) => {
      assertOwnNick(ctx, input.nick);
      const user = await ctx.prisma.paUsers.findUnique({
        where: { nick: input.nick },
        select: { id: true },
      });

      if (!user) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: `Player "${input.nick}" not found`,
        });
      }

      const mail = await ctx.prisma.paMail.findMany({
        where: {
          sentTo: user.id,
        },
        orderBy: { time: "desc" },
      });

      return { mail };
    }),

  sendMail: privateProcedure
    .input(
      z.object({
        nick: z.string(),
        news: z.string(),
        header: z.string(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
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

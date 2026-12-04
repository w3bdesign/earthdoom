import { createTRPCRouter, privateProcedure } from "@/server/api/trpc";

import { TRPCError } from "@trpc/server";
import { z } from "zod";

import { assertOwnNick, findOwnPlayerId, getOwnPlayerId } from "./ownership";

export const paNewsRouter = createTRPCRouter({
  // News is only written by the server (see paMilitary.militaryAction):
  // a public addNews let any player forge reports into anyone's inbox.

  getAllNewsByUserId: privateProcedure
    .input(z.object({ nick: z.string() }))
    .query(async ({ ctx, input }) => {
      assertOwnNick(ctx, input.nick);
      const owner = await findOwnPlayerId(ctx);
      // Without a player there is no news; `sentTo: undefined` would match everyone
      if (owner === null) return { news: [] };

      const news = await ctx.prisma.paNews.findMany({
        where: {
          sentTo: owner,
        },
        orderBy: { time: "desc" },
      });

      return { news };
    }),

  deleteSingleNews: privateProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx, input }) => {
      const owner = await getOwnPlayerId(ctx);
      const deleteNews = await ctx.prisma.paNews.deleteMany({
        where: { id: input.id, sentTo: owner },
      });
      if (deleteNews.count === 0) {
        throw new TRPCError({ code: "NOT_FOUND", message: "News not found" });
      }
      return { deleteNews };
    }),

  deleteAllNews: privateProcedure
    .input(z.object({ nick: z.string() }))
    .mutation(async ({ ctx, input }) => {
      assertOwnNick(ctx, input.nick);
      // getOwnPlayerId throws without a player, so the filter is never undefined
      // (an undefined `sentTo` would delete every player's news)
      const owner = await getOwnPlayerId(ctx);

      const deleteNews = await ctx.prisma.paNews.deleteMany({
        where: {
          sentTo: owner,
        },
      });
      return { deleteNews };
    }),
});

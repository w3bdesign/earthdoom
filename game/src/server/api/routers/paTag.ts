import { z } from "zod";
import crypto from "crypto";
import { TRPCError } from "@trpc/server";

import { createTRPCRouter, privateProcedure } from "@/server/api/trpc";

import { requireOwnPlayerId } from "./ownership";

/** Same rule the create form shows: letters only */
const tagNameInput = z
  .string()
  .trim()
  .min(1)
  .max(20)
  .regex(/^[A-Za-z]+$/, "Letters only");

const hashPassword = (password: string) =>
  crypto.createHash("sha256").update(password).digest("hex");

/** A fresh alliance password and the hash that is stored for it */
const newPassword = () => {
  const password = crypto.randomUUID();
  return { password, hashedPassword: hashPassword(password) };
};

export const paTagRouter = createTRPCRouter({
  // Public alliance list: never includes the password (hash)
  getAll: privateProcedure.query(({ ctx }) => {
    return ctx.prisma.paTag.findMany({
      select: { id: true, tag: true, leader: true },
    });
  }),

  createAlliance: privateProcedure
    .input(z.object({ tagName: tagNameInput }))
    .mutation(async ({ ctx, input }) => {
      const { tagName } = input;
      const playerId = await requireOwnPlayerId(ctx);

      const player = await ctx.prisma.paUsers.findUniqueOrThrow({
        where: { id: playerId },
      });

      if (player.tag) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Leave your alliance first",
        });
      }

      const alreadyExists = () =>
        new TRPCError({
          code: "CONFLICT",
          message: `Alliance "${tagName}" already exists`,
        });
      const { password, hashedPassword } = newPassword();

      // PaTag has no unique index on `tag` alone, so the duplicate check and the
      // insert run in one serializable transaction: two players racing for the
      // same name can't both win, and neither can one player creating two.
      let tagCreated;
      try {
        tagCreated = await ctx.prisma.$transaction(
          async (tx) => {
            // "ABC" and "abc" would look like the same alliance to players
            const tagExists = await tx.paTag.findFirst({
              where: { tag: { equals: tagName, mode: "insensitive" } },
              select: { id: true },
            });
            if (tagExists) throw alreadyExists();

            const created = await tx.paTag.create({
              data: {
                tag: tagName,
                password: hashedPassword,
                leader: player.nick,
              },
              select: { id: true, tag: true, leader: true },
            });

            const { count } = await tx.paUsers.updateMany({
              where: { id: playerId, tag: "" },
              data: { tag: tagName },
            });
            if (count === 0) {
              throw new TRPCError({
                code: "BAD_REQUEST",
                message: "Leave your alliance first",
              });
            }
            return created;
          },
          { isolationLevel: "Serializable" },
        );
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        // P2034: the other transaction won the race
        if ((error as { code?: string })?.code === "P2034")
          throw alreadyExists();
        throw error;
      }

      // Return the plaintext password once so the leader can share it
      return { ...tagCreated, password };
    }),

  /** Leader only: replaces the alliance password and returns the new one once */
  resetPassword: privateProcedure.mutation(async ({ ctx }) => {
    const playerId = await requireOwnPlayerId(ctx);
    const player = await ctx.prisma.paUsers.findUniqueOrThrow({
      where: { id: playerId },
    });

    const notLeader = () =>
      new TRPCError({
        code: "FORBIDDEN",
        message: "Only the alliance leader can do this",
      });
    if (!player.tag) throw notLeader();

    const { password, hashedPassword } = newPassword();
    const { count } = await ctx.prisma.paTag.updateMany({
      where: { tag: player.tag, leader: player.nick },
      data: { password: hashedPassword },
    });
    if (count === 0) throw notLeader();

    return { password };
  }),

  joinAlliance: privateProcedure
    .input(z.object({ tagPassword: z.string().min(1).max(100) }))
    .mutation(async ({ ctx, input }) => {
      const playerId = await requireOwnPlayerId(ctx);

      const tagExists = await ctx.prisma.paTag.findFirst({
        where: { password: hashPassword(input.tagPassword) },
        select: { tag: true },
      });

      if (!tagExists) {
        throw new TRPCError({
          code: "NOT_FOUND",
          message: "Wrong password or alliance not found",
        });
      }

      await ctx.prisma.paUsers.update({
        where: { id: playerId },
        data: { tag: tagExists.tag },
      });

      return "Joined alliance";
    }),

  leaveAlliance: privateProcedure.mutation(async ({ ctx }) => {
    const playerId = await requireOwnPlayerId(ctx);

    await ctx.prisma.paUsers.update({
      where: { id: playerId },
      data: { tag: "" },
    });
  }),
});

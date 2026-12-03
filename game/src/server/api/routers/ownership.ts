import type { PrismaClient } from "@prisma/client";
import { TRPCError } from "@trpc/server";

/**
 * Ownership checks for per-player data (mail, news).
 *
 * The client still sends `nick`/`sentTo`, because those inputs are part of the
 * React Query cache keys, but the server decides identity from the signed-in
 * session (`ctx.username`) and never trusts the input on its own.
 */
type OwnerCtx = {
  username?: string | null;
  prisma: Pick<PrismaClient, "paUsers">;
};

/** Throws FORBIDDEN unless `nick` is the signed-in user's own nick. */
export const assertOwnNick = (ctx: Pick<OwnerCtx, "username">, nick: string) => {
  if (!ctx.username || nick !== ctx.username) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Not your data" });
  }
};

/** The signed-in user's player id, or null when they have no player yet. */
export const findOwnPlayerId = async (ctx: OwnerCtx): Promise<number | null> => {
  if (!ctx.username) return null;
  const player = await ctx.prisma.paUsers.findUnique({
    where: { nick: ctx.username },
    select: { id: true },
  });
  return player?.id ?? null;
};

/** Like findOwnPlayerId, but throws FORBIDDEN when there is no player. */
export const getOwnPlayerId = async (ctx: OwnerCtx): Promise<number> => {
  const id = await findOwnPlayerId(ctx);
  if (id === null) {
    throw new TRPCError({ code: "FORBIDDEN", message: "No player for this user" });
  }
  return id;
};

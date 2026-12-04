import { z } from "zod";
import { TRPCError } from "@trpc/server";

import type { Prisma, PrismaClient } from "@/generated/prisma/client";

import { MAX_ORDER, type CatalogItem } from "./catalog";

/** How many of something to order: a positive whole number with a sane cap */
export const orderAmount = z.number().int().positive().max(MAX_ORDER);

/** Looks up an item, so an unknown field can never be priced at 0 */
export const priceOf = (
  catalog: Map<string, CatalogItem>,
  field: string,
): CatalogItem => {
  const item = catalog.get(field);
  if (!item) {
    throw new TRPCError({ code: "BAD_REQUEST", message: "Unknown item" });
  }
  return item;
};

export const cannotAfford = () =>
  new TRPCError({ code: "BAD_REQUEST", message: "You can not afford this" });

/** Throws unless the player has at least `crystal` credits and `titanium` titanium */
export const assertCanAfford = (
  player: { crystal: number; metal: number },
  crystal: number,
  titanium: number,
) => {
  if (player.crystal < crystal || player.metal < titanium) throw cannotAfford();
};

type ChargeArgs = {
  id: number;
  crystal: number;
  titanium: number;
  /** Extra preconditions that must still hold when the row is written */
  where?: Prisma.PaUsersWhereInput;
  data?: Prisma.PaUsersUpdateManyMutationInput;
};

/**
 * Charges the player and applies `data` in one conditional UPDATE, so two
 * requests racing each other can't both spend the same credits. Throws when the
 * player can no longer pay (or `where` no longer matches). Returns the fresh row.
 */
export const chargePlayer = async (
  prisma: Pick<PrismaClient, "paUsers">,
  { id, crystal, titanium, where = {}, data = {} }: ChargeArgs,
) => {
  const { count } = await prisma.paUsers.updateMany({
    where: {
      ...where,
      id,
      crystal: { gte: crystal },
      metal: { gte: titanium },
    },
    data: {
      ...data,
      crystal: { decrement: crystal },
      metal: { decrement: titanium },
    },
  });
  if (count === 0) throw cannotAfford();
  return prisma.paUsers.findUniqueOrThrow({ where: { id } });
};

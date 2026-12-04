import { z } from "zod";
import { TRPCError } from "@trpc/server";

import type { PaUsers } from "@/generated/prisma/client";

import { createTRPCRouter, privateProcedure } from "@/server/api/trpc";

import { calculateLand } from "@/utils/functions";
import {
  type BDU_LABELS,
  INFILTRATION,
  INFILTRATION_TYPES,
  type UNIT_LABELS,
} from "@/components/features/Spying/constants/SPYING";

import { SPYING_CATALOG } from "./catalog";
import { requireOwnPlayerId } from "./ownership";
import { assertCanAfford, chargePlayer, orderAmount, priceOf } from "./orders";

/** Allowed dynamic field names for spying/energy on PaUsers */
const spyingFields = ["ui_roids", "sats"] as const;

type UnitType = keyof typeof UNIT_LABELS;
type BduType = keyof typeof BDU_LABELS;

/** Squad plus base, as in spying.php */
const unitTotal = (target: PaUsers, unit: UnitType) =>
  target[unit] + target[`${unit}_base`];

const bduCounts = (target: PaUsers): Record<BduType, number> => ({
  rcannons: target.rcannons,
  avengers: target.avengers,
  lstalkers: target.lstalkers,
});

const unitCounts = (target: PaUsers): Record<UnitType, number> => ({
  infinitys: unitTotal(target, "infinitys"),
  wraiths: unitTotal(target, "wraiths"),
  warfrigs: unitTotal(target, "warfrigs"),
  destroyers: unitTotal(target, "destroyers"),
  cobras: unitTotal(target, "cobras"),
  astropods: unitTotal(target, "astropods"),
  scorpions: unitTotal(target, "scorpions"),
});

const sum = (values: Record<string, number>) =>
  Object.values(values).reduce((total, value) => total + value, 0);

/** Basic infiltration: overview of the target. Grabbers are not counted as units, as in spying.php. */
const basicReport = (target: PaUsers) => {
  const { astropods: _grabbers, ...combatUnits } = unitCounts(target);
  return {
    score: target.score,
    metal: target.metal,
    crystal: target.crystal,
    asteroid_metal: target.asteroid_metal,
    asteroid_crystal: target.asteroid_crystal,
    civilians: target.civilians,
    ui_roids: target.ui_roids,
    sleep: target.sleep !== 0,
    bdu: sum(bduCounts(target)),
    units: sum(combatUnits),
  };
};

/** Builds the report for one scan, with only the fields that scan reveals */
const buildScanReport = (
  scanType: (typeof INFILTRATION_TYPES)[number],
  target: PaUsers,
) => {
  const header = { target: { id: target.id, nick: target.nick } };
  switch (scanType) {
    case "basic":
      return { ...header, type: "basic" as const, basic: basicReport(target) };
    case "unit":
      return { ...header, type: "unit" as const, units: unitCounts(target) };
    case "bdu":
      return { ...header, type: "bdu" as const, bdu: bduCounts(target) };
  }
};

export type ScanReport = ReturnType<typeof buildScanReport>;

export const paSpyingRouter = createTRPCRouter({
  spyingInitiate: privateProcedure
    .input(
      z.object({
        buildingFieldName: z.enum(spyingFields),
        unitAmount: orderAmount,
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { buildingFieldName: field, unitAmount } = input;
      const item = priceOf(SPYING_CATALOG, field);
      const playerId = await requireOwnPlayerId(ctx);

      const player = await ctx.prisma.paUsers.findUniqueOrThrow({
        where: { id: playerId },
      });
      const requirement = item.requires as keyof typeof player | undefined;
      if (requirement && player[requirement] !== 1) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Required research is not finished",
        });
      }

      const crystal = item.crystal * unitAmount;
      const titanium = item.titanium * unitAmount;
      assertCanAfford(player, crystal, titanium);

      // Scouts find land; power plants are just bought
      const increment =
        field === "ui_roids" ? calculateLand(unitAmount) : unitAmount;

      return await chargePlayer(ctx.prisma, {
        id: playerId,
        crystal,
        titanium,
        data: { [field]: { increment } },
      });
    }),

  /** Basic, unit or BDU infiltration of another player, paid for with energy */
  spyingScan: privateProcedure
    .input(
      z.object({
        scanType: z.enum(INFILTRATION_TYPES),
        targetNick: z.string().trim().min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const scan = INFILTRATION[input.scanType];
      const playerId = await requireOwnPlayerId(ctx);

      if ("requires" in scan) {
        const player = await ctx.prisma.paUsers.findUniqueOrThrow({
          where: { id: playerId },
        });
        if (player[scan.requires] !== 1) {
          throw new TRPCError({
            code: "BAD_REQUEST",
            message: "Required research is not finished",
          });
        }
      }

      const target = await ctx.prisma.paUsers.findUnique({
        where: { nick: input.targetNick },
      });
      if (!target) {
        throw new TRPCError({ code: "NOT_FOUND", message: "No such player" });
      }
      if (target.id === playerId) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "You can not spy on yourself",
        });
      }

      // One conditional UPDATE, so two scans racing can't spend the same energy
      const { count } = await ctx.prisma.paUsers.updateMany({
        where: { id: playerId, energy: { gte: scan.energy } },
        data: { energy: { decrement: scan.energy } },
      });
      if (count === 0) {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "Not enough energy",
        });
      }

      return buildScanReport(input.scanType, target);
    }),
});

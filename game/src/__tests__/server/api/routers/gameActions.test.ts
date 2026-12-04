import type { PrismaClient } from "@/generated/prisma/client";
import { mockDeep, mockReset } from "jest-mock-extended";

// Real tRPC router/procedure without the auth middleware: ctx is passed directly
jest.mock("@/server/api/trpc", () => {
  const { initTRPC } =
    jest.requireActual<typeof import("@trpc/server")>("@trpc/server");
  const t = initTRPC.context<Record<string, unknown>>().create();
  return { createTRPCRouter: t.router, privateProcedure: t.procedure };
});

import { paConstructRouter } from "@/server/api/routers/paConstruct";
import { paMilitaryRouter } from "@/server/api/routers/paMilitary";
import { paSpyingRouter } from "@/server/api/routers/paSpying";
import { paUsersRouter } from "@/server/api/routers/paUsers";

const prisma = mockDeep<PrismaClient>();
const OWN_ID = 1;

const ctxFor = (username: string | undefined) => ({
  prisma,
  username,
  userId: username ?? null,
});
const construct = (username?: string) =>
  paConstructRouter.createCaller(ctxFor(username));
const military = (username?: string) =>
  paMilitaryRouter.createCaller(ctxFor(username));
const spying = (username?: string) =>
  paSpyingRouter.createCaller(ctxFor(username));
const users = (username?: string) =>
  paUsersRouter.createCaller(ctxFor(username));

/** "admin" is player 1 with 10 undeveloped land; "rival" is player 2. */
const seedPlayers = () =>
  prisma.paUsers.findUnique.mockImplementation(((args: {
    where: { nick?: string; id?: number };
  }) => {
    const { nick, id } = args.where;
    if (nick === "admin" || id === OWN_ID)
      return Promise.resolve({ id: OWN_ID, ui_roids: 10, x: 3 });
    if (nick === "rival") return Promise.resolve({ id: 2, x: 3 });
    return Promise.resolve(null);
  }) as never);

const cost = {
  buildingCostCrystal: 100,
  buildingCostTitanium: 50,
  buildingETA: 8,
};

beforeEach(() => {
  mockReset(prisma);
  seedPlayers();
  prisma.paUsers.update.mockResolvedValue({ id: OWN_ID } as never);
});

describe("constructBuilding", () => {
  it("sets the building ETA and charges the signed-in player", async () => {
    prisma.paUsers.findUnique.mockImplementation((() => {
      const query = Promise.resolve({ id: OWN_ID }) as Promise<unknown> & {
        construction: () => Promise<unknown>;
      };
      query.construction = () => Promise.resolve({ id: 55 });
      return query;
    }) as never);

    await construct("admin").constructBuilding({
      buildingFieldName: "c_metal",
      ...cost,
    });

    expect(prisma.paConstruct.update).toHaveBeenCalledWith({
      where: { id: 55 },
      data: { c_metal: { set: 8 } },
    });
    expect(prisma.paUsers.update).toHaveBeenCalledWith({
      where: { id: OWN_ID },
      data: { crystal: { decrement: 100 }, metal: { decrement: 50 } },
    });
  });

  it("rejects a user without a player", async () => {
    await expect(
      construct("newbie").constructBuilding({
        buildingFieldName: "c_metal",
        ...cost,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND", message: "Player not found" });
    expect(prisma.paUsers.update).not.toHaveBeenCalled();
  });
});

describe("developLand", () => {
  it("turns undeveloped land into the chosen asteroid type", async () => {
    await construct("admin").developLand({
      buildingFieldName: "asteroid_metal",
      ...cost,
      unitAmount: 4,
    });

    expect(prisma.paUsers.update).toHaveBeenCalledWith({
      where: { id: OWN_ID },
      data: {
        asteroid_metal: { increment: 4 },
        crystal: { decrement: 400 },
        ui_roids: { decrement: 4 },
      },
    });
  });

  it("refuses to develop more land than the player has", async () => {
    await expect(
      construct("admin").developLand({
        buildingFieldName: "asteroid_crystal",
        ...cost,
        unitAmount: 11,
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Not enough land",
    });
    expect(prisma.paUsers.update).not.toHaveBeenCalled();
  });

  it("charges nothing when no amount is given", async () => {
    await construct("admin").developLand({
      buildingFieldName: "asteroid_crystal",
      ...cost,
    });
    expect(prisma.paUsers.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ crystal: { decrement: 0 } }),
      }),
    );
  });

  it("rejects a user without a player", async () => {
    await expect(
      construct(undefined).developLand({
        buildingFieldName: "asteroid_crystal",
        ...cost,
        unitAmount: 1,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("militaryAction", () => {
  it.each([
    ["attack", "war"],
    ["defend", "def"],
  ] as const)("%s sets %s to the target's id", async (mode, field) => {
    await military("admin").militaryAction({
      Userid: OWN_ID,
      target: "rival",
      mode,
    });
    expect(prisma.paUsers.update).toHaveBeenCalledWith({
      where: { id: OWN_ID },
      data: { [field]: 2, wareta: 30 },
    });
  });

  it("spends energy when the action has a cost", async () => {
    await military("admin").militaryAction({
      Userid: OWN_ID,
      target: "rival",
      mode: "attack",
      energyCost: 250,
    });
    expect(prisma.paUsers.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ energy: { decrement: 250 } }),
      }),
    );
  });

  it("ignores a zero energy cost", async () => {
    await military("admin").militaryAction({
      Userid: OWN_ID,
      target: "rival",
      mode: "attack",
      energyCost: 0,
    });
    const args = prisma.paUsers.update.mock.calls[0]?.[0];
    expect(args?.data).not.toHaveProperty("energy");
  });

  it("rejects an unknown target", async () => {
    await expect(
      military("admin").militaryAction({
        Userid: OWN_ID,
        target: "ghost",
        mode: "attack",
      }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: 'Target player "ghost" not found',
    });
    expect(prisma.paUsers.update).not.toHaveBeenCalled();
  });

  it("retreatTroops clears the attack", async () => {
    await military("admin").retreatTroops({ Userid: OWN_ID });
    expect(prisma.paUsers.update).toHaveBeenCalledWith({
      where: { id: OWN_ID },
      data: { war: -1 },
    });
  });
});

describe("spyingInitiate", () => {
  it("charges per scout and adds the land found", async () => {
    jest.spyOn(Math, "random").mockReturnValue(0);
    await spying("admin").spyingInitiate({
      buildingFieldName: "ui_roids",
      ...cost,
      unitAmount: 3,
    });
    expect(prisma.paUsers.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: OWN_ID },
        data: expect.objectContaining({ crystal: { decrement: 300 } }),
      }),
    );
    jest.restoreAllMocks();
  });

  it("rejects a user without a player", async () => {
    await expect(
      spying("newbie").spyingInitiate({ buildingFieldName: "sats", ...cost }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("researchBuilding and produceUnit", () => {
  it("researchBuilding sets the ETA and charges the signed-in player", async () => {
    await users("admin").researchBuilding({
      buildingFieldName: "r_energy",
      ...cost,
    });
    expect(prisma.paUsers.update).toHaveBeenCalledWith({
      where: { id: OWN_ID },
      data: {
        r_energy: 8,
        crystal: { decrement: 100 },
        metal: { decrement: 50 },
      },
    });
  });

  it("produceUnit queues units and charges for every one", async () => {
    await users("admin").produceUnit({
      buildingFieldName: "p_wraiths",
      buildingFieldNameETA: "p_wraiths_eta",
      ...cost,
      unitAmount: 3,
    });
    expect(prisma.paUsers.update).toHaveBeenCalledWith({
      where: { id: OWN_ID },
      data: {
        p_wraiths: { increment: 3 },
        p_wraiths_eta: 8,
        crystal: { decrement: 300 },
        metal: { decrement: 150 },
      },
    });
  });

  it.each(["researchBuilding", "produceUnit"] as const)(
    "%s rejects a user without a player",
    async (proc) => {
      const input = {
        buildingFieldName:
          proc === "researchBuilding" ? "r_energy" : "p_wraiths",
        buildingFieldNameETA: "p_wraiths_eta",
        unitAmount: 1,
        ...cost,
      } as never;
      await expect(users("newbie")[proc](input)).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
    },
  );
});

describe("incoming fleets", () => {
  const fleet = {
    id: 9,
    nick: "raider",
    astropods: 1,
    infinitys: 2,
    wraiths: 3,
    warfrigs: 4,
    destroyers: 5,
    scorpions: 6,
    defeta: 12,
    wareta: 3,
  };

  it("describes friendly fleets defending the player", async () => {
    prisma.paUsers.findMany.mockResolvedValue([fleet] as never);
    await expect(
      users("admin").getFriendlies({ nick: "admin" }),
    ).resolves.toEqual({
      defenders:
        "Friendly incoming fleet of 21 units: raider #9 (ETA: 7 ticks)",
    });
    expect(prisma.paUsers.findMany).toHaveBeenCalledWith({
      where: { def: OWN_ID },
    });
  });

  it("describes hostile fleets attacking the player", async () => {
    prisma.paUsers.findMany.mockResolvedValue([fleet, fleet] as never);
    const { hostiles } = await users("admin").getHostiles({ nick: "admin" });
    expect(hostiles).toBe(
      [
        "Hostile incoming fleet of 21 units: raider #9 (ETA: 0 ticks)",
        "Hostile incoming fleet of 21 units: raider #9 (ETA: 0 ticks)",
      ].join("\n \n"),
    );
    expect(prisma.paUsers.findMany).toHaveBeenCalledWith({
      where: { war: OWN_ID },
    });
  });

  it.each(["getFriendlies", "getHostiles"] as const)(
    "%s returns nothing for an unknown nick (never an unfiltered query)",
    async (proc) => {
      const result = await users("admin")[proc]({ nick: "ghost" });
      expect(Object.values(result)).toEqual([""]);
      expect(prisma.paUsers.findMany).not.toHaveBeenCalled();
    },
  );

  it("lists fleets heading into the player's continent", async () => {
    prisma.paUsers.findMany
      .mockResolvedValueOnce([
        { war: 4, wareta: 8, nick: "raider", id: 9 },
      ] as never)
      .mockResolvedValueOnce([
        { def: 5, defeta: 14, nick: "ally", id: 10 },
      ] as never);

    await expect(
      users("admin").getContinentIncoming({ nick: "admin" }),
    ).resolves.toEqual({
      hostiles: "Continent incoming fleet: raider is attacking #4 (ETA: 3)",
      friendly: "Continent incoming fleet: ally is defending #5 (ETA: 4)",
    });
    expect(prisma.paUsers.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { motd: 3, war: { gt: 0 } } }),
    );
  });

  it("getContinentIncoming returns nothing for an unknown nick", async () => {
    await expect(
      users("admin").getContinentIncoming({ nick: "ghost" }),
    ).resolves.toEqual({ hostiles: "", friendly: "" });
    expect(prisma.paUsers.findMany).not.toHaveBeenCalled();
  });
});

describe("createPlayer", () => {
  beforeEach(() => {
    jest.spyOn(console, "log").mockImplementation(() => undefined);
    jest.spyOn(console, "warn").mockImplementation(() => undefined);
    jest.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => jest.restoreAllMocks());

  it("creates the player with an empty construction row", async () => {
    const created = { id: 3, nick: "newbie", construction: { id: 30 } };
    prisma.paUsers.create.mockResolvedValue(created as never);

    await expect(
      users("newbie").createPlayer({ nick: "newbie" }),
    ).resolves.toEqual(created);
    expect(prisma.paUsers.create).toHaveBeenCalledWith({
      data: { nick: "newbie", construction: { create: {} } },
      include: { construction: true },
    });
  });

  it("only lets users create a player with their own nick", async () => {
    await expect(
      users("newbie").createPlayer({ nick: "someone-else" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(prisma.paUsers.findUnique).not.toHaveBeenCalled();
  });

  it("refuses a nick that already has a player", async () => {
    await expect(
      users("admin").createPlayer({ nick: "admin" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(prisma.paUsers.create).not.toHaveBeenCalled();
  });

  it("wraps unexpected database errors", async () => {
    prisma.paUsers.create.mockRejectedValue(new Error("db down"));
    await expect(
      users("newbie").createPlayer({ nick: "newbie" }),
    ).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
  });
});

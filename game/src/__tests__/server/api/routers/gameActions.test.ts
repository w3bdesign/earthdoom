import type { PrismaClient } from "@/generated/prisma/client";
import type * as TRPCServer from "@trpc/server";
import { mockDeep, mockReset } from "vitest-mock-extended";

// Real tRPC router/procedure without the auth middleware: ctx is passed directly
vi.mock("@/server/api/trpc", async () => {
  const { initTRPC } = await vi.importActual<typeof TRPCServer>("@trpc/server");
  const t = initTRPC.context<Record<string, unknown>>().create();
  return { createTRPCRouter: t.router, privateProcedure: t.procedure };
});

import { paConstructRouter } from "@/server/api/routers/paConstruct";
import { paMilitaryRouter } from "@/server/api/routers/paMilitary";
import { paSpyingRouter } from "@/server/api/routers/paSpying";
import { paTagRouter } from "@/server/api/routers/paTag";
import { paUsersRouter } from "@/server/api/routers/paUsers";

const prisma = mockDeep<PrismaClient>();
const OWN_ID = 1;
const RIVAL_ID = 2;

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
const tags = (username?: string) => paTagRouter.createCaller(ctxFor(username));
const users = (username?: string) =>
  paUsersRouter.createCaller(ctxFor(username));

/** The signed-in player's row; tests override what they need */
let ownRow: Record<string, unknown>;
const baseRow = () => ({
  id: OWN_ID,
  nick: "admin",
  crystal: 100_000,
  metal: 100_000,
  energy: 0,
  ui_roids: 10,
  x: 3,
  tag: "",
  war: 0,
  def: 0,
  r_energy: 0,
  r_odg: 0,
  p_wraiths: 0,
  astropods: 0,
  infinitys: 0,
  wraiths: 0,
  warfrigs: 0,
  destroyers: 0,
  scorpions: 0,
  construction: { id: 55, c_metal: 0, c_airport: 1, c_odg: 0 },
});

/** "admin" is player 1; "rival" is player 2 */
const seedPlayers = () => {
  prisma.paUsers.findUnique.mockImplementation(((args: {
    where: { nick?: string; id?: number };
  }) => {
    const { nick, id } = args.where;
    if (nick === "admin" || id === OWN_ID) return Promise.resolve(ownRow);
    if (nick === "rival") return Promise.resolve({ id: RIVAL_ID, x: 3 });
    return Promise.resolve(null);
  }) as never);
  prisma.paUsers.findUniqueOrThrow.mockImplementation((() =>
    Promise.resolve(ownRow)) as never);
};

/** Values sent by a tampered client; the server must ignore them */
const forgedCost = {
  buildingCostCrystal: -1_000_000,
  buildingCostTitanium: -1_000_000,
  buildingETA: 0,
};

const lastUpdateMany = () => prisma.paUsers.updateMany.mock.calls.at(-1)?.[0];

beforeEach(() => {
  mockReset(prisma);
  ownRow = baseRow();
  seedPlayers();
  prisma.paUsers.updateMany.mockResolvedValue({ count: 1 });
  prisma.paConstruct.updateMany.mockResolvedValue({ count: 1 });
  prisma.$transaction.mockImplementation(((fn: (tx: unknown) => unknown) =>
    fn(prisma)) as never);
});

describe("constructBuilding", () => {
  it("charges the catalogue price and starts the building", async () => {
    await construct("admin").constructBuilding({
      buildingFieldName: "c_metal",
    });

    // Titanium extractor: 500 credits, 20 ticks (BUILDINGS.tsx)
    expect(lastUpdateMany()).toEqual({
      where: { id: OWN_ID, crystal: { gte: 500 }, metal: { gte: 0 } },
      data: { crystal: { decrement: 500 }, metal: { decrement: 0 } },
    });
    expect(prisma.paConstruct.updateMany).toHaveBeenCalledWith({
      where: { id: 55, c_metal: 0 },
      data: { c_metal: 20 },
    });
  });

  it("ignores cost and ETA sent by the client", async () => {
    await construct("admin").constructBuilding({
      buildingFieldName: "c_metal",
      ...forgedCost,
    } as never);
    expect(lastUpdateMany()?.data).toEqual({
      crystal: { decrement: 500 },
      metal: { decrement: 0 },
    });
    expect(prisma.paConstruct.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { c_metal: 20 } }),
    );
  });

  it("refuses a building the player can't afford", async () => {
    ownRow = { ...baseRow(), crystal: 499 };
    await expect(
      construct("admin").constructBuilding({ buildingFieldName: "c_metal" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(prisma.paUsers.updateMany).not.toHaveBeenCalled();
  });

  it("refuses a building that is already built or in progress", async () => {
    ownRow = { ...baseRow(), construction: { id: 55, c_metal: 7 } };
    await expect(
      construct("admin").constructBuilding({ buildingFieldName: "c_metal" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(prisma.paUsers.updateMany).not.toHaveBeenCalled();
  });

  it("fails (and rolls back) when a racing request already spent the credits", async () => {
    prisma.paUsers.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      construct("admin").constructBuilding({ buildingFieldName: "c_metal" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(prisma.paConstruct.updateMany).not.toHaveBeenCalled();
  });

  it("rejects an item that is not in the catalogue", async () => {
    await expect(
      construct("admin").constructBuilding({ buildingFieldName: "c_amp1" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST", message: "Unknown item" });
  });

  it("rejects a user without a player", async () => {
    await expect(
      construct("newbie").constructBuilding({ buildingFieldName: "c_metal" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND", message: "Player not found" });
    expect(prisma.paUsers.updateMany).not.toHaveBeenCalled();
  });
});

describe("developLand", () => {
  it("turns undeveloped land into the chosen asteroid type at catalogue price", async () => {
    await construct("admin").developLand({
      buildingFieldName: "asteroid_metal",
      unitAmount: 4,
    });

    // Titanium mines: 300 credits each (RESOURCE.tsx)
    expect(lastUpdateMany()).toEqual({
      where: {
        id: OWN_ID,
        ui_roids: { gte: 4 },
        crystal: { gte: 1200 },
        metal: { gte: 0 },
      },
      data: {
        asteroid_metal: { increment: 4 },
        ui_roids: { decrement: 4 },
        crystal: { decrement: 1200 },
        metal: { decrement: 0 },
      },
    });
  });

  it("refuses to develop more land than the player has", async () => {
    await expect(
      construct("admin").developLand({
        buildingFieldName: "asteroid_crystal",
        unitAmount: 11,
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Not enough land",
    });
    expect(prisma.paUsers.updateMany).not.toHaveBeenCalled();
  });

  it.each([0, -5, 1.5])("rejects an amount of %p", async (unitAmount) => {
    await expect(
      construct("admin").developLand({
        buildingFieldName: "asteroid_crystal",
        unitAmount,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(prisma.paUsers.updateMany).not.toHaveBeenCalled();
  });
});

describe("militaryAction", () => {
  beforeEach(() => {
    ownRow = { ...baseRow(), wraiths: 10, energy: 1000 };
  });

  it.each([
    ["attack", "war"],
    ["defend", "def"],
  ] as const)("%s sends the caller's own fleet", async (mode, field) => {
    await military("admin").militaryAction({ target: "rival", mode });
    expect(lastUpdateMany()).toMatchObject({
      where: { id: OWN_ID, war: 0, def: 0 },
      data: { [field]: RIVAL_ID, wareta: 30 },
    });
  });

  it("ignores a Userid sent by the client", async () => {
    await military("admin").militaryAction({
      Userid: RIVAL_ID,
      target: "rival",
      mode: "attack",
    } as never);
    expect(lastUpdateMany()?.where).toMatchObject({ id: OWN_ID });
  });

  it("charges energy per ship on the server, ignoring a client cost", async () => {
    await military("admin").militaryAction({
      target: "rival",
      mode: "attack",
      energyCost: 0,
    } as never);
    // 10 ships × 9 energy
    expect(lastUpdateMany()).toMatchObject({
      where: { energy: { gte: 90 } },
      data: { energy: { decrement: 90 } },
    });
  });

  it("defending is free", async () => {
    await military("admin").militaryAction({ target: "rival", mode: "defend" });
    expect(lastUpdateMany()?.data).not.toHaveProperty("energy");
  });

  it("refuses an attack the player can't power", async () => {
    ownRow = { ...baseRow(), wraiths: 10, energy: 89 };
    await expect(
      military("admin").militaryAction({ target: "rival", mode: "attack" }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Not enough energy",
    });
    expect(prisma.paUsers.updateMany).not.toHaveBeenCalled();
  });

  it("refuses when the fleet is already away", async () => {
    ownRow = { ...baseRow(), wraiths: 10, energy: 1000, war: RIVAL_ID };
    await expect(
      military("admin").militaryAction({ target: "rival", mode: "attack" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("refuses to target yourself", async () => {
    await expect(
      military("admin").militaryAction({ target: "admin", mode: "defend" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("refuses a player with no ships", async () => {
    ownRow = { ...baseRow(), energy: 1000 };
    await expect(
      military("admin").militaryAction({ target: "rival", mode: "defend" }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "You have no ships",
    });
  });

  it("writes the target's fleet warning on the server", async () => {
    await military("admin").militaryAction({ target: "rival", mode: "attack" });
    expect(prisma.paNews.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        sentTo: RIVAL_ID,
        header: "Incoming hostile fleet",
        news: "admin is attacking you, ETA 30 mins",
      }),
    });
  });

  it("does not warn anyone when a racing request already sent the fleet", async () => {
    prisma.paUsers.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      military("admin").militaryAction({ target: "rival", mode: "attack" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(prisma.paNews.create).not.toHaveBeenCalled();
  });

  it("rejects an unknown target", async () => {
    await expect(
      military("admin").militaryAction({ target: "ghost", mode: "attack" }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
      message: 'Target player "ghost" not found',
    });
    expect(prisma.paUsers.updateMany).not.toHaveBeenCalled();
  });

  it("retreatTroops only recalls the caller's own attacking fleet", async () => {
    await military("admin").retreatTroops();
    expect(lastUpdateMany()).toEqual({
      where: { id: OWN_ID, war: { gt: 0 } },
      data: { war: -1 },
    });
  });

  it("retreatTroops rejects a user without a player", async () => {
    await expect(military("newbie").retreatTroops()).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });
});

describe("spyingInitiate", () => {
  afterEach(() => vi.restoreAllMocks());

  it("charges the catalogue price per scout and adds the land found", async () => {
    vi.spyOn(Math, "random").mockReturnValue(0);
    await spying("admin").spyingInitiate({
      buildingFieldName: "ui_roids",
      unitAmount: 3,
      ...forgedCost,
    } as never);
    // Scout: 500 credits each (SPYING.tsx); Math.random() = 0 finds land every time
    expect(lastUpdateMany()).toEqual({
      where: { id: OWN_ID, crystal: { gte: 1500 }, metal: { gte: 0 } },
      data: {
        ui_roids: { increment: 3 },
        crystal: { decrement: 1500 },
        metal: { decrement: 0 },
      },
    });
  });

  it("buys power plants without also finding land", async () => {
    ownRow = { ...baseRow(), r_energy: 1 };
    await spying("admin").spyingInitiate({
      buildingFieldName: "sats",
      unitAmount: 2,
    });
    expect(lastUpdateMany()?.data).toEqual({
      sats: { increment: 2 },
      crystal: { decrement: 0 },
      metal: { decrement: 19_000 },
    });
  });

  it("refuses power plants before fusion research is finished", async () => {
    await expect(
      spying("admin").spyingInitiate({
        buildingFieldName: "sats",
        unitAmount: 1,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(prisma.paUsers.updateMany).not.toHaveBeenCalled();
  });

  it("rejects a negative amount", async () => {
    await expect(
      spying("admin").spyingInitiate({
        buildingFieldName: "ui_roids",
        unitAmount: -3,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("rejects a user without a player", async () => {
    await expect(
      spying("newbie").spyingInitiate({
        buildingFieldName: "ui_roids",
        unitAmount: 1,
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("spyingScan", () => {
  /** The rival's full row, as the scans read it */
  const rivalRow = () => ({
    id: RIVAL_ID,
    nick: "rival",
    tag: "SECRET",
    score: 12_345,
    metal: 700,
    crystal: 800,
    asteroid_metal: 4,
    asteroid_crystal: 6,
    civilians: 1500,
    ui_roids: 9,
    sleep: 1,
    rcannons: 1,
    avengers: 2,
    lstalkers: 3,
    infinitys: 10,
    infinitys_base: 1,
    wraiths: 20,
    wraiths_base: 2,
    warfrigs: 30,
    warfrigs_base: 3,
    destroyers: 40,
    destroyers_base: 4,
    cobras: 50,
    cobras_base: 5,
    astropods: 60,
    astropods_base: 6,
    scorpions: 70,
    scorpions_base: 7,
  });

  beforeEach(() => {
    const findOwn = prisma.paUsers.findUnique.getMockImplementation();
    prisma.paUsers.findUnique.mockImplementation(((args: {
      where: { nick?: string };
    }) =>
      args.where.nick === "rival"
        ? Promise.resolve(rivalRow())
        : findOwn!(args as never)) as never);
  });

  it.each([
    ["basic", 1000],
    ["unit", 1500],
    ["bdu", 3000],
  ] as const)("charges %s infiltration %i energy", async (scanType, energy) => {
    ownRow = { ...baseRow(), r_uscan: 1, r_oscan: 1 };
    await spying("admin").spyingScan({ scanType, targetNick: "rival" });
    expect(lastUpdateMany()).toEqual({
      where: { id: OWN_ID, energy: { gte: energy } },
      data: { energy: { decrement: energy } },
    });
  });

  it("basic infiltration reports the overview only", async () => {
    const report = await spying("admin").spyingScan({
      scanType: "basic",
      targetNick: " rival ",
    });
    expect(report).toEqual({
      type: "basic",
      target: { id: RIVAL_ID, nick: "rival" },
      basic: {
        score: 12_345,
        metal: 700,
        crystal: 800,
        asteroid_metal: 4,
        asteroid_crystal: 6,
        civilians: 1500,
        ui_roids: 9,
        sleep: true,
        bdu: 6,
        // Squad + base, without grabbers (as in spying.php)
        units: 11 + 22 + 33 + 44 + 55 + 77,
      },
    });
    expect(JSON.stringify(report)).not.toContain("SECRET");
  });

  it("unit infiltration counts squad and base per unit", async () => {
    ownRow = { ...baseRow(), r_uscan: 1 };
    const report = await spying("admin").spyingScan({
      scanType: "unit",
      targetNick: "rival",
    });
    expect(report).toEqual({
      type: "unit",
      target: { id: RIVAL_ID, nick: "rival" },
      units: {
        infinitys: 11,
        wraiths: 22,
        warfrigs: 33,
        destroyers: 44,
        cobras: 55,
        astropods: 66,
        scorpions: 77,
      },
    });
  });

  it("BDU infiltration reports each base defence unit", async () => {
    ownRow = { ...baseRow(), r_oscan: 1 };
    const report = await spying("admin").spyingScan({
      scanType: "bdu",
      targetNick: "rival",
    });
    expect(report).toEqual({
      type: "bdu",
      target: { id: RIVAL_ID, nick: "rival" },
      bdu: { rcannons: 1, avengers: 2, lstalkers: 3 },
    });
  });

  it.each(["unit", "bdu"] as const)(
    "refuses %s infiltration before its research is finished",
    async (scanType) => {
      await expect(
        spying("admin").spyingScan({ scanType, targetNick: "rival" }),
      ).rejects.toMatchObject({
        code: "BAD_REQUEST",
        message: "Required research is not finished",
      });
      expect(prisma.paUsers.updateMany).not.toHaveBeenCalled();
    },
  );

  it("rejects an unknown target", async () => {
    await expect(
      spying("admin").spyingScan({ scanType: "basic", targetNick: "ghost" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND", message: "No such player" });
    expect(prisma.paUsers.updateMany).not.toHaveBeenCalled();
  });

  it("rejects spying on yourself", async () => {
    await expect(
      spying("admin").spyingScan({ scanType: "basic", targetNick: "admin" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(prisma.paUsers.updateMany).not.toHaveBeenCalled();
  });

  it("rejects the scan when there is not enough energy", async () => {
    prisma.paUsers.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      spying("admin").spyingScan({ scanType: "basic", targetNick: "rival" }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Not enough energy",
    });
  });

  it("rejects an empty nick and unknown scan types", async () => {
    await expect(
      spying("admin").spyingScan({ scanType: "basic", targetNick: "  " }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      spying("admin").spyingScan({
        scanType: "fleet",
        targetNick: "rival",
      } as never),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

describe("researchBuilding and produceUnit", () => {
  it("researchBuilding charges the catalogue price and sets its ETA", async () => {
    await users("admin").researchBuilding({
      buildingFieldName: "r_odg",
      ...forgedCost,
    } as never);
    // BDU studies: 10000 credits + 10000 titanium, 60 ticks (RESEARCH.tsx)
    expect(lastUpdateMany()).toEqual({
      where: {
        r_odg: 0,
        id: OWN_ID,
        crystal: { gte: 10000 },
        metal: { gte: 10000 },
      },
      data: {
        r_odg: 60,
        crystal: { decrement: 10000 },
        metal: { decrement: 10000 },
      },
    });
  });

  it("researchBuilding refuses research that is already done", async () => {
    ownRow = { ...baseRow(), r_odg: 1 };
    await expect(
      users("admin").researchBuilding({ buildingFieldName: "r_odg" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("produceUnit queues units and charges the catalogue price for each", async () => {
    await users("admin").produceUnit({
      buildingFieldName: "p_wraiths",
      unitAmount: 3,
      ...forgedCost,
    } as never);
    // Shadow: 300 credits each, 10 ticks (PRODUCTION.tsx)
    expect(lastUpdateMany()).toEqual({
      where: {
        p_wraiths: 0,
        id: OWN_ID,
        crystal: { gte: 900 },
        metal: { gte: 0 },
      },
      data: {
        p_wraiths: 3,
        p_wraiths_eta: 10,
        crystal: { decrement: 900 },
        metal: { decrement: 0 },
      },
    });
  });

  it("produceUnit refuses a unit whose building is not finished", async () => {
    await expect(
      users("admin").produceUnit({
        buildingFieldName: "p_rcannons",
        unitAmount: 1,
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Required building is not finished",
    });
  });

  it("produceUnit refuses more than the player can afford", async () => {
    ownRow = { ...baseRow(), crystal: 899 };
    await expect(
      users("admin").produceUnit({
        buildingFieldName: "p_wraiths",
        unitAmount: 3,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(prisma.paUsers.updateMany).not.toHaveBeenCalled();
  });

  it.each([0, -1, 2.5, 1_000_001])(
    "produceUnit rejects an amount of %p",
    async (unitAmount) => {
      await expect(
        users("admin").produceUnit({
          buildingFieldName: "p_wraiths",
          unitAmount,
        }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    },
  );

  it.each(["researchBuilding", "produceUnit"] as const)(
    "%s rejects a user without a player",
    async (proc) => {
      const input = {
        buildingFieldName:
          proc === "researchBuilding" ? "r_energy" : "p_wraiths",
        unitAmount: 1,
      } as never;
      await expect(users("newbie")[proc](input)).rejects.toMatchObject({
        code: "NOT_FOUND",
      });
    },
  );
});

describe("alliances", () => {
  it("getAll never returns alliance passwords", async () => {
    await tags("admin").getAll();
    expect(prisma.paTag.findMany).toHaveBeenCalledWith({
      select: { id: true, tag: true, leader: true },
    });
  });

  it("createAlliance makes the caller the leader, whatever Userid is sent", async () => {
    prisma.paTag.create.mockResolvedValue({
      id: 1,
      tag: "ABC",
      leader: "admin",
    } as never);
    prisma.paUsers.updateMany.mockResolvedValue({ count: 1 });
    const created = await tags("admin").createAlliance({
      Userid: RIVAL_ID,
      tagName: "ABC",
    } as never);

    expect(prisma.paTag.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ tag: "ABC", leader: "admin" }),
      }),
    );
    expect(prisma.paUsers.updateMany).toHaveBeenCalledWith({
      where: { id: OWN_ID, tag: "" },
      data: { tag: "ABC" },
    });
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: "Serializable",
    });
    // Plaintext once for the leader; only the hash is stored
    const stored = prisma.paTag.create.mock.calls[0]?.[0].data.password;
    expect(created.password).toMatch(/^[0-9a-f-]{36}$/);
    expect(stored).not.toBe(created.password);
  });

  it.each(["", "a b", "x".repeat(21), "<script>"])(
    "createAlliance rejects the tag %p",
    async (tagName) => {
      await expect(
        tags("admin").createAlliance({ tagName }),
      ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    },
  );

  it("createAlliance treats tags that differ only in case as the same alliance", async () => {
    prisma.paTag.findFirst.mockResolvedValue({ id: 7 } as never);
    await expect(
      tags("admin").createAlliance({ tagName: "abc" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
    expect(prisma.paTag.findFirst).toHaveBeenCalledWith({
      where: { tag: { equals: "abc", mode: "insensitive" } },
      select: { id: true },
    });
    expect(prisma.paTag.create).not.toHaveBeenCalled();
  });

  it("createAlliance reports a lost race for the name as a conflict", async () => {
    prisma.$transaction.mockRejectedValueOnce(
      Object.assign(new Error("serialization failure"), { code: "P2034" }),
    );
    await expect(
      tags("admin").createAlliance({ tagName: "ABC" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("createAlliance rolls back when the player joined an alliance meanwhile", async () => {
    prisma.paTag.create.mockResolvedValue({
      id: 1,
      tag: "ABC",
      leader: "admin",
    } as never);
    prisma.paUsers.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      tags("admin").createAlliance({ tagName: "ABC" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("createAlliance refuses a player already in an alliance", async () => {
    ownRow = { ...baseRow(), tag: "OLD" };
    await expect(
      tags("admin").createAlliance({ tagName: "ABC" }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(prisma.paTag.create).not.toHaveBeenCalled();
  });

  it("joinAlliance only changes the caller's own tag", async () => {
    prisma.paTag.findFirst.mockResolvedValue({ tag: "ABC" } as never);
    await tags("admin").joinAlliance({
      Userid: RIVAL_ID,
      tagPassword: "secret",
    } as never);
    expect(prisma.paUsers.update).toHaveBeenCalledWith({
      where: { id: OWN_ID },
      data: { tag: "ABC" },
    });
  });

  it("leaveAlliance only clears the caller's own tag", async () => {
    await tags("admin").leaveAlliance();
    expect(prisma.paUsers.update).toHaveBeenCalledWith({
      where: { id: OWN_ID },
      data: { tag: "" },
    });
  });

  it("resetPassword is only for the leader of the caller's alliance", async () => {
    ownRow = { ...baseRow(), tag: "ABC" };
    prisma.paTag.updateMany.mockResolvedValue({ count: 1 });
    const { password } = await tags("admin").resetPassword();
    expect(password).toMatch(/^[0-9a-f-]{36}$/);
    expect(prisma.paTag.updateMany).toHaveBeenCalledWith({
      where: { tag: "ABC", leader: "admin" },
      data: { password: expect.not.stringMatching(password) as never },
    });

    prisma.paTag.updateMany.mockResolvedValue({ count: 0 });
    await expect(tags("admin").resetPassword()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("resetPassword refuses a player outside any alliance", async () => {
    await expect(tags("admin").resetPassword()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(prisma.paTag.updateMany).not.toHaveBeenCalled();
  });
});

describe("player reads are limited to the caller", () => {
  it.each([
    "getPlayerByNick",
    "getResourceOverview",
    "getFriendlies",
    "getHostiles",
    "getContinentIncoming",
  ] as const)("%s refuses another player's nick", async (proc) => {
    await expect(users("admin")[proc]({ nick: "rival" })).rejects.toMatchObject(
      {
        code: "FORBIDDEN",
      },
    );
    expect(prisma.paUsers.findMany).not.toHaveBeenCalled();
    expect(prisma.paConstruct.create).not.toHaveBeenCalled();
  });

  it("getAll returns only public profile fields", async () => {
    prisma.paUsers.findMany.mockResolvedValue([]);
    await users("admin").getAll();
    const select = prisma.paUsers.findMany.mock.calls[0]?.[0]?.select ?? {};
    expect(Object.keys(select).sort()).toEqual([
      "commander",
      "id",
      "newbie",
      "nick",
      "rank",
      "score",
      "size",
      "tag",
      "timer",
      "x",
      "y",
    ]);
  });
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
    "%s returns nothing when the caller has no player (never an unfiltered query)",
    async (proc) => {
      const result = await users("ghost")[proc]({ nick: "ghost" });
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

  it("getContinentIncoming returns nothing when the caller has no player", async () => {
    await expect(
      users("ghost").getContinentIncoming({ nick: "ghost" }),
    ).resolves.toEqual({ hostiles: "", friendly: "" });
    expect(prisma.paUsers.findMany).not.toHaveBeenCalled();
  });
});

describe("createPlayer", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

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

describe("transferUnits", () => {
  beforeEach(() => {
    ownRow = { ...baseRow(), wraiths: 10, wraiths_base: 4 };
  });

  it("moves squad ships to base in one conditional update", async () => {
    await military("admin").transferUnits({
      unit: "wraiths",
      amount: 6,
      direction: "toBase",
    });
    expect(lastUpdateMany()).toEqual({
      where: { id: OWN_ID, war: 0, def: 0, wraiths: { gte: 6 } },
      data: { wraiths: { decrement: 6 }, wraiths_base: { increment: 6 } },
    });
  });

  it("moves base ships back to the squad", async () => {
    await military("admin").transferUnits({
      unit: "wraiths",
      amount: 4,
      direction: "toSquad",
    });
    expect(lastUpdateMany()).toEqual({
      where: { id: OWN_ID, war: 0, def: 0, wraiths_base: { gte: 4 } },
      data: { wraiths_base: { decrement: 4 }, wraiths: { increment: 4 } },
    });
  });

  it("ignores a player id sent by the client", async () => {
    await military("admin").transferUnits({
      Userid: RIVAL_ID,
      unit: "wraiths",
      amount: 1,
      direction: "toBase",
    } as never);
    expect(lastUpdateMany()?.where).toMatchObject({ id: OWN_ID });
  });

  it("refuses to move more units than the player has", async () => {
    prisma.paUsers.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      military("admin").transferUnits({
        unit: "wraiths",
        amount: 11,
        direction: "toBase",
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Not enough units",
    });
  });

  it.each([
    ["attacking", { war: RIVAL_ID }],
    ["defending", { def: RIVAL_ID }],
    ["returning", { war: -1 }],
  ])("refuses while the fleet is %s", async (_state, fleet) => {
    ownRow = { ...ownRow, ...fleet };
    await expect(
      military("admin").transferUnits({
        unit: "wraiths",
        amount: 1,
        direction: "toBase",
      }),
    ).rejects.toMatchObject({
      code: "BAD_REQUEST",
      message: "Your fleet is away",
    });
    expect(prisma.paUsers.updateMany).not.toHaveBeenCalled();
  });

  it.each([
    ["an unknown unit", { unit: "credits", amount: 1 }],
    ["a base defence unit", { unit: "rcannons", amount: 1 }],
    ["a zero amount", { unit: "wraiths", amount: 0 }],
    ["a negative amount", { unit: "wraiths", amount: -5 }],
    ["a fractional amount", { unit: "wraiths", amount: 1.5 }],
  ])("rejects %s", async (_case, input) => {
    await expect(
      military("admin").transferUnits({
        ...input,
        direction: "toBase",
      } as never),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(prisma.paUsers.updateMany).not.toHaveBeenCalled();
  });

  it("rejects a user without a player", async () => {
    await expect(
      military("newbie").transferUnits({
        unit: "wraiths",
        amount: 1,
        direction: "toBase",
      }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

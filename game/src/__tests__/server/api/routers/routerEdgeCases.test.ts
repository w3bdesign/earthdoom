import type { PrismaClient } from "@/generated/prisma/client";
import type * as TRPCServer from "@trpc/server";
import type * as Catalog from "@/server/api/routers/catalog";
import { mockDeep, mockReset } from "vitest-mock-extended";

// Real tRPC router/procedure without the auth middleware: ctx is passed directly
vi.mock("@/server/api/trpc", async () => {
  const { initTRPC } = await vi.importActual<typeof TRPCServer>("@trpc/server");
  const t = initTRPC.context<Record<string, unknown>>().create();
  return { createTRPCRouter: t.router, privateProcedure: t.procedure };
});

// Every real production item has an ETA field; add one without, to cover that path
vi.mock("@/server/api/routers/catalog", async () => {
  const actual = await vi.importActual<typeof Catalog>(
    "@/server/api/routers/catalog",
  );
  const production = new Map(actual.PRODUCTION_CATALOG);
  production.set("p_missiles", { crystal: 10, titanium: 0, eta: 3 });
  return { ...actual, PRODUCTION_CATALOG: production };
});

import { paConstructRouter } from "@/server/api/routers/paConstruct";
import { paMailRouter } from "@/server/api/routers/paMail";
import { paMilitaryRouter } from "@/server/api/routers/paMilitary";
import { paNewsRouter } from "@/server/api/routers/paNews";
import { paTagRouter } from "@/server/api/routers/paTag";
import { paUsersRouter } from "@/server/api/routers/paUsers";

const prisma = mockDeep<PrismaClient>();
const OWN_ID = 1;

const ctxFor = (username?: string) => ({
  prisma,
  username,
  userId: username ?? null,
});
const construct = (username?: string) =>
  paConstructRouter.createCaller(ctxFor(username));
const mail = (username?: string) => paMailRouter.createCaller(ctxFor(username));
const military = (username?: string) =>
  paMilitaryRouter.createCaller(ctxFor(username));
const news = (username?: string) => paNewsRouter.createCaller(ctxFor(username));
const tags = (username?: string) => paTagRouter.createCaller(ctxFor(username));
const users = (username?: string) =>
  paUsersRouter.createCaller(ctxFor(username));

let ownRow: Record<string, unknown>;

beforeEach(() => {
  mockReset(prisma);
  ownRow = {
    id: OWN_ID,
    nick: "admin",
    crystal: 100_000,
    metal: 100_000,
    tag: "",
    p_missiles: 0,
    p_wraiths: 0,
    construction: { id: 55, c_metal: 0, c_airport: 1 },
  };
  prisma.paUsers.findUnique.mockImplementation(((args: {
    where: { nick?: string; id?: number };
  }) => {
    const { nick, id } = args.where;
    return Promise.resolve(nick === "admin" || id === OWN_ID ? ownRow : null);
  }) as never);
  prisma.paUsers.findUniqueOrThrow.mockImplementation((() =>
    Promise.resolve(ownRow)) as never);
  prisma.paUsers.updateMany.mockResolvedValue({ count: 1 });
  prisma.paConstruct.updateMany.mockResolvedValue({ count: 1 });
  prisma.$transaction.mockImplementation(((fn: (tx: unknown) => unknown) =>
    fn(prisma)) as never);
});

describe("ownership", () => {
  it("treats a request without a username as having no player", async () => {
    await expect(
      construct().constructBuilding({ buildingFieldName: "c_metal" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(prisma.paUsers.findUnique).not.toHaveBeenCalled();
  });
});

describe("paConstruct", () => {
  it("refuses to build for a player without a construction row", async () => {
    ownRow.construction = null;
    await expect(
      construct("admin").constructBuilding({ buildingFieldName: "c_metal" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("rolls back when the building was started by a racing request", async () => {
    prisma.paConstruct.updateMany.mockResolvedValue({ count: 0 });
    await expect(
      construct("admin").constructBuilding({ buildingFieldName: "c_metal" }),
    ).rejects.toMatchObject({ code: "CONFLICT" });
  });
});

describe("paMail", () => {
  it("getAllMailByNick 404s when the signed-in user has no player", async () => {
    await expect(
      mail("ghost").getAllMailByNick({ nick: "ghost" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(prisma.paMail.findMany).not.toHaveBeenCalled();
  });

  it("sendMail 404s for an unknown recipient", async () => {
    await expect(
      mail("admin").sendMail({ nick: "nobody", header: "Hi", news: "Hello" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(prisma.paMail.create).not.toHaveBeenCalled();
  });
});

describe("paMilitary", () => {
  it("retreatTroops refuses when no fleet is attacking", async () => {
    prisma.paUsers.updateMany.mockResolvedValue({ count: 0 });
    await expect(military("admin").retreatTroops()).rejects.toMatchObject({
      code: "BAD_REQUEST",
    });
    expect(prisma.paUsers.findUniqueOrThrow).not.toHaveBeenCalled();
  });
});

describe("paNews", () => {
  it("returns the signed-in player's news, newest first", async () => {
    const items = [{ id: 9, sentTo: OWN_ID }];
    prisma.paNews.findMany.mockResolvedValue(items as never);
    await expect(
      news("admin").getAllNewsByUserId({ nick: "admin" }),
    ).resolves.toEqual({ news: items });
    expect(prisma.paNews.findMany).toHaveBeenCalledWith({
      where: { sentTo: OWN_ID },
      orderBy: { time: "desc" },
    });
  });
});

describe("paTag", () => {
  it("createAlliance rethrows unexpected database errors", async () => {
    const boom = new Error("db down");
    prisma.$transaction.mockRejectedValue(boom);
    await expect(
      tags("admin").createAlliance({ tagName: "ABC" }),
    ).rejects.toMatchObject({ message: "db down" });
  });

  it("joinAlliance 404s on a wrong password", async () => {
    prisma.paTag.findFirst.mockResolvedValue(null);
    await expect(
      tags("admin").joinAlliance({ tagPassword: "wrong" }),
    ).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(prisma.paUsers.update).not.toHaveBeenCalled();
  });

  it("resetPassword refuses a player without an alliance", async () => {
    await expect(tags("admin").resetPassword()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(prisma.paTag.updateMany).not.toHaveBeenCalled();
  });

  it("resetPassword refuses a member who is not the leader", async () => {
    ownRow.tag = "ABC";
    prisma.paTag.updateMany.mockResolvedValue({ count: 0 });
    await expect(tags("admin").resetPassword()).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });
});

describe("paUsers queries", () => {
  it("createPlayer wraps a non-Error failure", async () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    const error = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    prisma.paUsers.findUnique.mockResolvedValue(null);
    prisma.paUsers.create.mockRejectedValue("plain string failure");

    await expect(
      users("newbie").createPlayer({ nick: "newbie" }),
    ).rejects.toMatchObject({ code: "INTERNAL_SERVER_ERROR" });
    expect(error).toHaveBeenCalledWith(
      "[CreatePlayer] FAILED - Unexpected error",
      expect.objectContaining({
        error: "plain string failure",
        stack: undefined,
        errorType: "String",
      }),
    );
  });

  it("getResourceOverview reads only the caller's own resources", async () => {
    await users("admin").getResourceOverview({ nick: "admin" });
    expect(prisma.paUsers.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { nick: "admin" } }),
    );
    await expect(
      users("admin").getResourceOverview({ nick: "rival" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("getAttackedPlayer and getDefendedPlayer return id and nick only", async () => {
    const select = { id: true, nick: true };
    await users("admin").getAttackedPlayer({ Warid: 7 });
    expect(prisma.paUsers.findUnique).toHaveBeenLastCalledWith({
      where: { id: 7 },
      select,
    });
    await users("admin").getDefendedPlayer({ Defid: 8 });
    expect(prisma.paUsers.findUnique).toHaveBeenLastCalledWith({
      where: { id: 8 },
      select,
    });
  });

  describe("getPlayerByNick", () => {
    it("returns null for an unknown player", async () => {
      prisma.paUsers.findUnique.mockResolvedValue(null);
      await expect(
        users("admin").getPlayerByNick({ nick: "admin" }),
      ).resolves.toBeNull();
    });

    it("flattens the construction into the player, keeping the player id", async () => {
      prisma.paUsers.findUnique.mockResolvedValue({
        id: OWN_ID,
        nick: "admin",
        paConstructId: 55,
        construction: { id: 55, c_metal: 1 },
      } as never);
      await expect(
        users("admin").getPlayerByNick({ nick: "admin" }),
      ).resolves.toEqual({
        id: OWN_ID,
        nick: "admin",
        paConstructId: 55,
        c_metal: 1,
      });
      expect(prisma.paConstruct.create).not.toHaveBeenCalled();
    });

    it.each([
      ["no paConstructId", { paConstructId: null, construction: { id: 3 } }],
      ["a missing construction row", { paConstructId: 3, construction: null }],
    ])("creates and links a construction for %s", async (_label, row) => {
      prisma.paUsers.findUnique.mockResolvedValue({
        id: OWN_ID,
        nick: "admin",
        ...row,
      } as never);
      prisma.paConstruct.create.mockResolvedValue({
        id: 99,
        c_metal: 0,
      } as never);

      const result = await users("admin").getPlayerByNick({ nick: "admin" });

      expect(prisma.paUsers.update).toHaveBeenCalledWith({
        where: { id: OWN_ID },
        data: { paConstructId: 99 },
      });
      expect(result).toMatchObject({ id: OWN_ID, nick: "admin", c_metal: 0 });
    });
  });

  it("getContinentIncoming shows ETA 0 for fleets about to land", async () => {
    prisma.paUsers.findUnique.mockResolvedValue({ id: OWN_ID, x: 3 } as never);
    prisma.paUsers.findMany
      .mockResolvedValueOnce([
        { war: 4, wareta: 2, nick: "raider", id: 5 },
      ] as never)
      .mockResolvedValueOnce([
        { def: 4, defeta: 9, nick: "ally", id: 6 },
      ] as never);

    await expect(
      users("admin").getContinentIncoming({ nick: "admin" }),
    ).resolves.toEqual({
      hostiles: "Continent incoming fleet: raider is attacking #4 (ETA: 0)",
      friendly: "Continent incoming fleet: ally is defending #4 (ETA: 0)",
    });
  });

  it("produceUnit refuses a unit that is already in training", async () => {
    ownRow.p_wraiths = 5;
    await expect(
      users("admin").produceUnit({
        buildingFieldName: "p_wraiths",
        unitAmount: 1,
      }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("produceUnit sets no ETA field for units without one", async () => {
    await users("admin").produceUnit({
      buildingFieldName: "p_missiles",
      unitAmount: 2,
    });
    expect(prisma.paUsers.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ p_missiles: 2 }),
      }),
    );
    const data = prisma.paUsers.updateMany.mock.calls.at(-1)?.[0]
      .data as Record<string, unknown>;
    expect(Object.keys(data).some((key) => key.endsWith("_eta"))).toBe(false);
  });
});

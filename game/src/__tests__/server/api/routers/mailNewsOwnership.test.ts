import type { PrismaClient } from "@/generated/prisma/client";
import { mockDeep, mockReset } from "jest-mock-extended";

// Real tRPC router/procedure without the auth middleware: ctx is passed directly
jest.mock("@/server/api/trpc", () => {
  const { initTRPC } = jest.requireActual<typeof import("@trpc/server")>("@trpc/server");
  const t = initTRPC.context<Record<string, unknown>>().create();
  return { createTRPCRouter: t.router, privateProcedure: t.procedure };
});

import { paMailRouter } from "@/server/api/routers/paMail";
import { paNewsRouter } from "@/server/api/routers/paNews";

const prisma = mockDeep<PrismaClient>();
const OWN_ID = 1;

const asUser = (username: string | null) => ({
  mail: paMailRouter.createCaller({ prisma, username: username ?? undefined, userId: username }),
  news: paNewsRouter.createCaller({ prisma, username: username ?? undefined, userId: username }),
});

/** "admin" owns player 1; every other nick has no player. */
const seedPlayers = () =>
  prisma.paUsers.findUnique.mockImplementation(((args: { where: { nick: string } }) =>
    Promise.resolve(args.where.nick === "admin" ? { id: OWN_ID } : null)) as never);

beforeEach(() => {
  mockReset(prisma);
  seedPlayers();
});

describe("mail ownership", () => {
  it("returns no unseen mail when the user has no player (never an unfiltered query)", async () => {
    await expect(
      asUser("newbie").mail.getUnseenMailByUserId({ nick: "newbie" }),
    ).resolves.toEqual({ email: [] });
    expect(prisma.paMail.findMany).not.toHaveBeenCalled();
  });

  it("scopes unseen mail to the signed-in player", async () => {
    prisma.paMail.findMany.mockResolvedValue([]);
    await asUser("admin").mail.getUnseenMailByUserId({ nick: "admin" });
    expect(prisma.paMail.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { sentTo: OWN_ID, seen: 0 } }),
    );
  });

  it.each(["getUnseenMailByUserId", "getAllMailByNick"] as const)(
    "%s rejects another player's nick",
    async (proc) => {
      await expect(asUser("admin").mail[proc]({ nick: "rival" })).rejects.toMatchObject({
        code: "FORBIDDEN",
      });
      expect(prisma.paMail.findMany).not.toHaveBeenCalled();
    },
  );

  it("rejects requests without a username", async () => {
    await expect(
      asUser(null).mail.getAllMailByNick({ nick: "admin" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("only deletes mail addressed to the signed-in player", async () => {
    prisma.paMail.deleteMany.mockResolvedValue({ count: 1 });
    await expect(asUser("admin").mail.deleteEmail({ id: 9 })).resolves.toEqual({ count: 1 });
    expect(prisma.paMail.deleteMany).toHaveBeenCalledWith({
      where: { id: 9, sentTo: OWN_ID },
    });
  });

  it("reports NOT_FOUND when deleting someone else's mail", async () => {
    prisma.paMail.deleteMany.mockResolvedValue({ count: 0 });
    await expect(asUser("admin").mail.deleteEmail({ id: 9 })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("marks only the caller's own mailbox as seen", async () => {
    prisma.paMail.updateMany.mockResolvedValue({ count: 2 });
    await asUser("admin").mail.markAsSeen({ sentTo: OWN_ID });
    expect(prisma.paMail.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { sentTo: OWN_ID, seen: 0 } }),
    );

    await expect(asUser("admin").mail.markAsSeen({ sentTo: 2 })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(prisma.paMail.updateMany).toHaveBeenCalledTimes(1);
  });

  it("no longer exposes an endpoint returning every player's mail", () => {
    expect(Object.keys(paMailRouter._def.procedures)).not.toContain("getAll");
  });
});

describe("news ownership", () => {
  it("returns no news when the user has no player (never an unfiltered query)", async () => {
    await expect(
      asUser("newbie").news.getAllNewsByUserId({ nick: "newbie" }),
    ).resolves.toEqual({ news: [] });
    expect(prisma.paNews.findMany).not.toHaveBeenCalled();
  });

  it("rejects reading another player's news", async () => {
    await expect(
      asUser("admin").news.getAllNewsByUserId({ nick: "rival" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("never runs an unfiltered deleteAllNews for a user without a player", async () => {
    await expect(
      asUser("newbie").news.deleteAllNews({ nick: "newbie" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(prisma.paNews.deleteMany).not.toHaveBeenCalled();
  });

  it("deleteAllNews only clears the caller's own news", async () => {
    prisma.paNews.deleteMany.mockResolvedValue({ count: 3 });
    await asUser("admin").news.deleteAllNews({ nick: "admin" });
    expect(prisma.paNews.deleteMany).toHaveBeenCalledWith({ where: { sentTo: OWN_ID } });

    await expect(
      asUser("admin").news.deleteAllNews({ nick: "rival" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("deleteSingleNews is scoped to the caller and 404s otherwise", async () => {
    prisma.paNews.deleteMany.mockResolvedValueOnce({ count: 1 });
    await asUser("admin").news.deleteSingleNews({ id: 5 });
    expect(prisma.paNews.deleteMany).toHaveBeenCalledWith({
      where: { id: 5, sentTo: OWN_ID },
    });

    prisma.paNews.deleteMany.mockResolvedValueOnce({ count: 0 });
    await expect(asUser("admin").news.deleteSingleNews({ id: 6 })).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("still lets players send news to others (fleet warnings)", async () => {
    prisma.paNews.create.mockResolvedValue({} as never);
    await asUser("admin").news.addNews({ sentTo: 2, news: "x", header: "y" });
    expect(prisma.paNews.create).toHaveBeenCalled();
  });

  it("no longer exposes an endpoint returning every player's news", () => {
    expect(Object.keys(paNewsRouter._def.procedures)).not.toContain("getAll");
  });
});

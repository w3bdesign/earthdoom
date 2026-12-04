import type { PrismaClient } from "@/generated/prisma/client";
import type * as TRPCServer from "@trpc/server";
import { mockDeep, mockReset } from "vitest-mock-extended";

// Real tRPC router/procedure without the auth middleware: ctx is passed directly
vi.mock("@/server/api/trpc", async () => {
  const { initTRPC } = await vi.importActual<typeof TRPCServer>("@trpc/server");
  const t = initTRPC.context<Record<string, unknown>>().create();
  return { createTRPCRouter: t.router, privateProcedure: t.procedure };
});

import { paMailRouter } from "@/server/api/routers/paMail";
import { paNewsRouter } from "@/server/api/routers/paNews";

const prisma = mockDeep<PrismaClient>();
const OWN_ID = 1;

const asUser = (username: string | null) => ({
  mail: paMailRouter.createCaller({
    prisma,
    username: username ?? undefined,
    userId: username,
  }),
  news: paNewsRouter.createCaller({
    prisma,
    username: username ?? undefined,
    userId: username,
  }),
});

/** "admin" owns player 1; every other nick has no player. */
const seedPlayers = () =>
  prisma.paUsers.findUnique.mockImplementation(((args: {
    where: { nick: string };
  }) =>
    Promise.resolve(
      args.where.nick === "admin" ? { id: OWN_ID } : null,
    )) as never);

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

  it.each([
    "getUnseenMailByUserId",
    "getAllMailByNick",
    "getSentMailByNick",
  ] as const)("%s rejects another player's nick", async (proc) => {
    await expect(
      asUser("admin").mail[proc]({ nick: "rival" }),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(prisma.paMail.findMany).not.toHaveBeenCalled();
  });

  it("returns no sent mail when the user has no player (never an unfiltered query)", async () => {
    await expect(
      asUser("newbie").mail.getSentMailByNick({ nick: "newbie" }),
    ).resolves.toEqual({ mail: [] });
    expect(prisma.paMail.findMany).not.toHaveBeenCalled();
  });

  it("scopes sent mail to the signed-in sender and names each recipient", async () => {
    prisma.paMail.findMany.mockResolvedValue([
      {
        id: 1,
        sentTo: 2,
        sentFrom: OWN_ID,
        time: 2,
        news: "a",
        seen: 0,
        header: "A",
      },
      {
        id: 2,
        sentTo: 3,
        sentFrom: OWN_ID,
        time: 1,
        news: "b",
        seen: 1,
        header: "B",
      },
    ]);
    prisma.paUsers.findMany.mockResolvedValue([
      { id: 2, nick: "rival" },
    ] as never);

    const { mail } = await asUser("admin").mail.getSentMailByNick({
      nick: "admin",
    });

    expect(prisma.paMail.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { sentFrom: OWN_ID } }),
    );
    expect(prisma.paUsers.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: { in: [2, 3] } } }),
    );
    expect(mail.map((m) => m.toNick)).toEqual(["rival", "Unknown"]);
  });

  it("names inbox senders, with Unknown for mail sent before sentFrom existed", async () => {
    prisma.paMail.findMany.mockResolvedValue([
      {
        id: 1,
        sentTo: OWN_ID,
        sentFrom: 2,
        time: 2,
        news: "a",
        seen: 0,
        header: "A",
      },
      {
        id: 2,
        sentTo: OWN_ID,
        sentFrom: 0,
        time: 1,
        news: "b",
        seen: 0,
        header: "B",
      },
    ]);
    prisma.paUsers.findMany.mockResolvedValue([
      { id: 2, nick: "rival" },
    ] as never);

    const { mail } = await asUser("admin").mail.getAllMailByNick({
      nick: "admin",
    });

    // sentFrom 0 is never looked up
    expect(prisma.paUsers.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: { in: [2] } } }),
    );
    expect(mail.map((m) => m.fromNick)).toEqual(["rival", "Unknown"]);
  });

  it("skips the nick lookup when there is no mail", async () => {
    prisma.paMail.findMany.mockResolvedValue([]);
    await expect(
      asUser("admin").mail.getSentMailByNick({ nick: "admin" }),
    ).resolves.toEqual({ mail: [] });
    expect(prisma.paUsers.findMany).not.toHaveBeenCalled();
  });

  it("records the signed-in player as the sender", async () => {
    prisma.paUsers.findUnique.mockImplementation(((args: {
      where: { nick: string };
    }) =>
      Promise.resolve(
        args.where.nick === "admin"
          ? { id: OWN_ID }
          : args.where.nick === "rival"
            ? { id: 2 }
            : null,
      )) as never);
    prisma.paMail.create.mockResolvedValue({} as never);

    await asUser("admin").mail.sendMail({
      nick: "rival",
      news: "hi",
      header: "yo",
    });

    expect(prisma.paMail.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ sentTo: 2, sentFrom: OWN_ID }),
    });
  });

  it("refuses to send mail for a user without a player", async () => {
    await expect(
      asUser("newbie").mail.sendMail({
        nick: "admin",
        news: "hi",
        header: "yo",
      }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(prisma.paMail.create).not.toHaveBeenCalled();
  });

  it("rejects requests without a username", async () => {
    await expect(
      asUser(null).mail.getAllMailByNick({ nick: "admin" }),
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("only deletes mail addressed to the signed-in player", async () => {
    prisma.paMail.deleteMany.mockResolvedValue({ count: 1 });
    await expect(asUser("admin").mail.deleteEmail({ id: 9 })).resolves.toEqual({
      count: 1,
    });
    expect(prisma.paMail.deleteMany).toHaveBeenCalledWith({
      where: { id: 9, sentTo: OWN_ID },
    });
  });

  it("reports NOT_FOUND when deleting someone else's mail", async () => {
    prisma.paMail.deleteMany.mockResolvedValue({ count: 0 });
    await expect(
      asUser("admin").mail.deleteEmail({ id: 9 }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("marks only the caller's own mailbox as seen", async () => {
    prisma.paMail.updateMany.mockResolvedValue({ count: 2 });
    await asUser("admin").mail.markAsSeen({ sentTo: OWN_ID });
    expect(prisma.paMail.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { sentTo: OWN_ID, seen: 0 } }),
    );

    await expect(
      asUser("admin").mail.markAsSeen({ sentTo: 2 }),
    ).rejects.toMatchObject({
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
    expect(prisma.paNews.deleteMany).toHaveBeenCalledWith({
      where: { sentTo: OWN_ID },
    });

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
    await expect(
      asUser("admin").news.deleteSingleNews({ id: 6 }),
    ).rejects.toMatchObject({
      code: "NOT_FOUND",
    });
  });

  it("does not let players write news into other inboxes (fleet warnings come from the server)", () => {
    expect(Object.keys(paNewsRouter._def.procedures)).not.toContain("addNews");
  });

  it("no longer exposes an endpoint returning every player's news", () => {
    expect(Object.keys(paNewsRouter._def.procedures)).not.toContain("getAll");
  });
});

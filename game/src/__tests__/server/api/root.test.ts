const mocks = vi.hoisted(() => ({
  createServerSideHelpers: vi.fn((opts: unknown) => ({ opts })),
}));

vi.mock("@clerk/nextjs/server", () => ({ auth: vi.fn() }));
vi.mock("@/server/auth/username", () => ({ getUsername: vi.fn() }));
vi.mock("@/server/db", () => ({ prisma: { tag: "prisma" } }));
vi.mock("@/env.mjs", () => ({ env: { NODE_ENV: "test" } }));
// ESM-only package; nothing here serialises, so a pass-through is enough
vi.mock("superjson", () => ({
  __esModule: true,
  default: { serialize: vi.fn(), deserialize: vi.fn() },
}));
vi.mock("@trpc/react-query/server", () => ({
  createServerSideHelpers: mocks.createServerSideHelpers,
}));

import superjson from "superjson";
import { appRouter, createCaller } from "@/server/api/root";
import { generateSSGHelper } from "@/server/helpers/ssgHelper";

describe("appRouter", () => {
  it("mounts every feature router", () => {
    expect(Object.keys(appRouter._def.record).sort()).toEqual([
      "paConstruct",
      "paMail",
      "paMilitary",
      "paNews",
      "paSpying",
      "paTag",
      "paUsers",
    ]);
  });

  it("builds a server-side caller that enforces auth", async () => {
    const caller = createCaller({
      prisma: {} as never,
      userId: null,
      username: undefined,
    });
    await expect(caller.paUsers.getAll()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
  });
});

describe("generateSSGHelper", () => {
  it("creates anonymous server-side helpers over the app router", () => {
    generateSSGHelper();
    expect(mocks.createServerSideHelpers).toHaveBeenCalledWith({
      router: appRouter,
      ctx: { prisma: { tag: "prisma" }, userId: null, username: undefined },
      transformer: superjson,
    });
  });
});

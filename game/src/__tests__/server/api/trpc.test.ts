/**
 * @jest-environment node
 */
import { TRPCError } from "@trpc/server";

import { env } from "@/env.mjs";
import {
  createCallerFactory,
  createTRPCRouter,
  privateProcedure,
} from "@/server/api/trpc";

jest.mock("@/env.mjs", () => ({
  env: { NODE_ENV: "test", DEV_AUTH_BYPASS: false },
}));

jest.mock("@/server/db", () => ({ prisma: {} }));

jest.mock("@clerk/nextjs/server", () => ({
  getAuth: jest.fn(),
  clerkClient: jest.fn(),
}));

const mutableEnv = env as unknown as {
  NODE_ENV: "development" | "test" | "production";
  DEV_AUTH_BYPASS: boolean;
};

const testRouter = createTRPCRouter({
  whoAmI: privateProcedure.query(({ ctx }) => ({
    userId: ctx.userId,
    username: ctx.username,
  })),
});

const createCaller = createCallerFactory(testRouter);
type CallerContext = Parameters<typeof createCaller>[0];

const callAs = (userId: string | null, username?: string) =>
  createCaller({ prisma: {}, userId, username } as unknown as CallerContext);

const setEnv = (
  nodeEnv: "development" | "test" | "production",
  devAuthBypass: boolean,
) => {
  mutableEnv.NODE_ENV = nodeEnv;
  mutableEnv.DEV_AUTH_BYPASS = devAuthBypass;
};

describe("privateProcedure auth middleware (C3)", () => {
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    warnSpy = jest.spyOn(console, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    warnSpy.mockRestore();
    setEnv("test", false);
  });

  it("keeps the real Clerk identity in development even when the bypass is on", async () => {
    setEnv("development", true);

    await expect(callAs("user_123", "realPlayer").whoAmI()).resolves.toEqual({
      userId: "user_123",
      username: "realPlayer",
    });
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("keeps the real Clerk identity in production", async () => {
    setEnv("production", false);

    await expect(callAs("user_123", "realPlayer").whoAmI()).resolves.toEqual({
      userId: "user_123",
      username: "realPlayer",
    });
  });

  it("falls back to admin and logs a warning with no session, development and bypass on", async () => {
    setEnv("development", true);

    await expect(callAs(null).whoAmI()).resolves.toEqual({
      userId: "admin",
      username: "admin",
    });
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy.mock.calls[0]?.[0]).toContain("DEV_AUTH_BYPASS");
  });

  it("rejects with no session in development when the bypass is off", async () => {
    setEnv("development", false);

    await expect(callAs(null).whoAmI()).rejects.toMatchObject({
      code: "UNAUTHORIZED",
    });
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it.each(["production", "test"] as const)(
    "rejects with no session in %s even when the bypass is on",
    async (nodeEnv) => {
      setEnv(nodeEnv, true);

      const call = callAs(null).whoAmI();

      await expect(call).rejects.toBeInstanceOf(TRPCError);
      await expect(call).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      expect(warnSpy).not.toHaveBeenCalled();
    },
  );
});

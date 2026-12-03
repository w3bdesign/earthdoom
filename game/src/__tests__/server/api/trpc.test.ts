const mockAuth = jest.fn();
const mockGetUsername = jest.fn();
const mockEnv = { NODE_ENV: "production" };

jest.mock("@clerk/nextjs/server", () => ({ auth: () => mockAuth() }));
jest.mock("@/server/auth/username", () => ({
  getUsername: (...args: unknown[]) => mockGetUsername(...args),
}));
jest.mock("@/server/db", () => ({ prisma: { tag: "prisma" } }));
// ESM-only package; createCaller never serialises, so a pass-through is enough
jest.mock("superjson", () => ({
  __esModule: true,
  default: {
    serialize: (json: unknown) => ({ json }),
    deserialize: (v: { json: unknown }) => v.json,
  },
}));
// Getter: the module is imported (and the factory run) before `mockEnv` is initialised
jest.mock("@/env.mjs", () => ({
  get env() {
    return mockEnv;
  },
}));

import {
  createTRPCContext,
  createTRPCRouter,
  privateProcedure,
} from "@/server/api/trpc";

/** Echoes the identity the auth middleware hands to procedures. */
const router = createTRPCRouter({
  whoami: privateProcedure.query(({ ctx }) => ({
    userId: ctx.userId,
    username: ctx.username,
  })),
});

const callAs = (userId: string | null, username?: string) =>
  router.createCaller({ prisma: {} as never, userId, username }).whoami();

describe("privateProcedure", () => {
  beforeEach(() => {
    mockEnv.NODE_ENV = "production";
  });

  it("rejects anonymous requests outside development", async () => {
    await expect(callAs(null)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("passes the signed-in identity through", async () => {
    await expect(callAs("user_1", "alice")).resolves.toEqual({
      userId: "user_1",
      username: "alice",
    });
  });

  it("acts as the seeded admin for anonymous requests in development", async () => {
    mockEnv.NODE_ENV = "development";
    await expect(callAs(null)).resolves.toEqual({
      userId: "admin",
      username: "admin",
    });
  });

  it("keeps a signed-in developer's own identity in development", async () => {
    mockEnv.NODE_ENV = "development";
    await expect(callAs("user_1", "alice")).resolves.toEqual({
      userId: "user_1",
      username: "alice",
    });
  });
});

describe("createTRPCContext", () => {
  it("resolves the username from the Clerk session", async () => {
    const claims = { username: "alice" };
    mockAuth.mockResolvedValue({ userId: "user_1", sessionClaims: claims });
    mockGetUsername.mockResolvedValue("alice");

    await expect(
      createTRPCContext({ headers: new Headers() }),
    ).resolves.toEqual({
      prisma: { tag: "prisma" },
      userId: "user_1",
      username: "alice",
    });
    expect(mockGetUsername).toHaveBeenCalledWith("user_1", claims);
  });
});

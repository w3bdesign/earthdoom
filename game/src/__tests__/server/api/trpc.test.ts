const mockAuth = vi.fn();
const mockGetUsername = vi.fn();
const mockEnv: { NODE_ENV: string; DEV_AUTH_BYPASS?: string } = {
  NODE_ENV: "production",
};

vi.mock("@clerk/nextjs/server", () => ({ auth: () => mockAuth() }));
vi.mock("@/server/auth/username", () => ({
  getUsername: (...args: unknown[]) => mockGetUsername(...args),
}));
vi.mock("@/server/db", () => ({ prisma: { tag: "prisma" } }));
// ESM-only package; createCaller never serialises, so a pass-through is enough
vi.mock("superjson", () => ({
  __esModule: true,
  default: {
    serialize: (json: unknown) => ({ json }),
    deserialize: (v: { json: unknown }) => v.json,
  },
}));
// Getter: the module is imported (and the factory run) before `mockEnv` is initialised
vi.mock("@/env.mjs", () => ({
  get env() {
    return mockEnv;
  },
}));

import { TRPCError } from "@trpc/server";
import { z } from "zod";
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
    delete mockEnv.DEV_AUTH_BYPASS;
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

  it("rejects anonymous requests in development unless the bypass is enabled", async () => {
    mockEnv.NODE_ENV = "development";
    await expect(callAs(null)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("never applies the bypass flag outside development", async () => {
    mockEnv.DEV_AUTH_BYPASS = "1";
    await expect(callAs(null)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("acts as the seeded admin for anonymous requests with the dev bypass on", async () => {
    mockEnv.NODE_ENV = "development";
    mockEnv.DEV_AUTH_BYPASS = "1";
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

describe("errorFormatter", () => {
  const format = (
    code: "INTERNAL_SERVER_ERROR" | "UNAUTHORIZED",
    message: string,
  ) => {
    const error = new TRPCError({ code, message });
    const shape = {
      message,
      code: -32603,
      data: { code, httpStatus: 500, path: "x", stack: "secret stack" },
    };
    const errorFormatter = router._def._config.errorFormatter as unknown as (
      opts: Record<string, unknown>,
    ) => { message: string; data: { code: string; stack?: string } };
    return errorFormatter({
      shape,
      error,
      type: "query",
      path: "x",
      input: undefined,
      ctx: undefined,
    });
  };

  beforeEach(() => {
    mockEnv.NODE_ENV = "production";
  });

  it("hides internal error details and stack in production", () => {
    const out = format(
      "INTERNAL_SERVER_ERROR",
      "Invalid `prisma.paUsers.findUnique()`",
    );
    expect(out.message).toBe("Internal server error");
    expect(out.data.stack).toBeUndefined();
    expect(out.data.code).toBe("INTERNAL_SERVER_ERROR");
  });

  it("keeps messages of deliberate errors", () => {
    expect(format("UNAUTHORIZED", "Not logged in").message).toBe(
      "Not logged in",
    );
  });

  it("shows full details in development", () => {
    mockEnv.NODE_ENV = "development";
    const out = format("INTERNAL_SERVER_ERROR", "db boom");
    expect(out.message).toBe("db boom");
    expect(out.data.stack).toBe("secret stack");
  });

  it("flattens Zod validation errors into data.zodError", () => {
    const zodError = z.object({ n: z.number() }).safeParse({ n: "x" }).error!;
    const error = new TRPCError({ code: "BAD_REQUEST", cause: zodError });
    const errorFormatter = router._def._config.errorFormatter as unknown as (
      opts: Record<string, unknown>,
    ) => { data: { zodError: unknown } };
    const out = errorFormatter({
      shape: { message: "bad", code: -32600, data: { code: "BAD_REQUEST" } },
      error,
      type: "query",
      path: "x",
      input: undefined,
      ctx: undefined,
    });
    expect(out.data.zodError).toEqual(zodError.flatten());
  });
});

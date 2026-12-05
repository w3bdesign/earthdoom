import type * as React from "react";

const mocks = vi.hoisted(() => ({
  headers: vi.fn(),
  auth: vi.fn(),
  getUsername: vi.fn(),
  createTRPCContext: vi.fn(),
  createCaller: vi.fn((createContext: () => unknown) => ({ createContext })),
  createHydrationHelpers: vi.fn(
    (caller: unknown, getQueryClient: () => unknown) => ({
      trpc: { caller, getQueryClient },
      HydrateClient: getQueryClient,
    }),
  ),
}));

// React's request `cache` only memoises inside RSC; a fresh wrapper per call
// keeps the shell and page query-client getters distinct, as in production
vi.mock("react", async (importActual) => ({
  ...(await importActual<typeof React>()),
  cache:
    <A extends unknown[], R>(fn: (...args: A) => R) =>
    (...args: A) =>
      fn(...args),
}));
vi.mock("next/headers", () => ({ headers: mocks.headers }));
vi.mock("@clerk/nextjs/server", () => ({ auth: mocks.auth }));
vi.mock("@trpc/react-query/rsc", () => ({
  createHydrationHelpers: mocks.createHydrationHelpers,
}));
vi.mock("@/server/api/root", () => ({ createCaller: mocks.createCaller }));
vi.mock("@/server/api/trpc", () => ({
  createTRPCContext: mocks.createTRPCContext,
}));
vi.mock("@/server/auth/username", () => ({ getUsername: mocks.getUsername }));
vi.mock("@/utils/query-client", () => ({
  makeQueryClient: () => ({ tag: "queryClient" }),
}));

import {
  getShellQueryClient,
  getViewer,
  HydrateClient,
  HydrateShell,
  shellTrpc,
  trpc,
} from "@/trpc/server";

type Helpers = {
  caller: { createContext: () => Promise<unknown> };
  getQueryClient: () => unknown;
};

describe("trpc/server", () => {
  it("builds the tRPC context from the request headers", async () => {
    mocks.headers.mockResolvedValue(new Headers({ "x-test": "1" }));
    mocks.createTRPCContext.mockResolvedValue({ tag: "ctx" });

    const { caller } = trpc as unknown as Helpers;
    await expect(caller.createContext()).resolves.toEqual({ tag: "ctx" });

    const [{ headers }] = mocks.createTRPCContext.mock.calls[0] as [
      { headers: Headers },
    ];
    expect(headers).toBeInstanceOf(Headers);
    expect(headers.get("x-test")).toBe("1");
  });

  it("gives the shell and the page separate hydration helpers on one caller", () => {
    const shell = shellTrpc as unknown as Helpers;
    const page = trpc as unknown as Helpers;

    expect(shell.caller).toBe(page.caller);
    expect(shell.getQueryClient).toBe(getShellQueryClient);
    expect(page.getQueryClient).not.toBe(getShellQueryClient);
    expect(HydrateShell).toBe(getShellQueryClient);
    expect(HydrateClient).toBe(page.getQueryClient);
    expect(getShellQueryClient()).toEqual({ tag: "queryClient" });
  });

  describe("getViewer", () => {
    it("returns the signed-in player's nick", async () => {
      const claims = { username: "alice" };
      mocks.auth.mockResolvedValue({ userId: "u1", sessionClaims: claims });
      mocks.getUsername.mockResolvedValue("alice");

      await expect(getViewer()).resolves.toEqual({ nick: "alice" });
      expect(mocks.getUsername).toHaveBeenCalledWith("u1", claims);
    });

    it("returns null when signed out", async () => {
      mocks.auth.mockResolvedValue({ userId: null, sessionClaims: null });
      mocks.getUsername.mockResolvedValue(undefined);

      await expect(getViewer()).resolves.toBeNull();
    });
  });
});

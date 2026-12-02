import "server-only";

import { cache } from "react";
import { headers } from "next/headers";
import { auth } from "@clerk/nextjs/server";
import { createHydrationHelpers } from "@trpc/react-query/rsc";

import { createCaller, type AppRouter } from "@/server/api/root";
import { createTRPCContext } from "@/server/api/trpc";
import { getUsername } from "@/server/auth/username";
import { makeQueryClient } from "@/utils/query-client";

/** One tRPC context per request, shared by the layout and the page. */
const createContext = cache(async () =>
  createTRPCContext({ headers: new Headers(await headers()) }),
);

const caller = createCaller(createContext);

/**
 * Two per-request QueryClients so each <Hydrate*> boundary only serializes its own
 * queries (no duplicate payload on hard loads):
 * - shell: what the (game) layout prefetches; dehydrated by <HydrateShell>
 * - page:  what a page prefetches; dehydrated by <HydrateClient>
 */
export const getShellQueryClient = cache(makeQueryClient);
const getPageQueryClient = cache(makeQueryClient);

export const { trpc: shellTrpc, HydrateClient: HydrateShell } =
  createHydrationHelpers<AppRouter>(caller, getShellQueryClient);

export const { trpc, HydrateClient } = createHydrationHelpers<AppRouter>(
  caller,
  getPageQueryClient,
);

/**
 * The signed-in player's nick: the Clerk username, which the client hooks use as
 * their query input. Deduplicated per request.
 */
export const getViewer = cache(async () => {
  const { userId, sessionClaims } = await auth();
  const nick = await getUsername(userId, sessionClaims);
  return nick ? { nick } : null;
});

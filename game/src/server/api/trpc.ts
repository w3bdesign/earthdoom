/**
 * YOU PROBABLY DON'T NEED TO EDIT THIS FILE, UNLESS:
 * 1. You want to modify request context (see Part 1).
 * 2. You want to create a new middleware or type of procedure (see Part 3).
 *
 * TL;DR - This is where all the tRPC server stuff is created and plugged in. The pieces you will
 * need to use are documented accordingly near the end.
 */

/**
 * 1. CONTEXT
 *
 * This section defines the "contexts" that are available in the backend API.
 *
 * These allow you to access things when processing a request, like the database, the session, etc.
 */
import { type CreateNextContextOptions } from "@trpc/server/adapters/next";

import { getAuth, clerkClient } from "@clerk/nextjs/server";
import { prisma } from "@/server/db";

import { env } from "@/env.mjs";

/**
 * This helper generates the "internals" for a tRPC context. If you need to use it, you can export
 * it from here.
 *
 * Examples of things you may need it for:
 * - testing, so we don't have to mock Next.js' req/res
 * - tRPC's `createSSGHelpers`, where we don't have req/res
 *
 * @see https://create.t3.gg/en/usage/trpc#-servertrpccontextts
 */

/**
 * This is the actual context you will use in your router. It will be used to process every request
 * that goes through your tRPC endpoint.
 *
 * @see https://trpc.io/docs/context
 */
export const createTRPCContext = async (opts: CreateNextContextOptions) => {
  const session = getAuth(opts.req);

  const { userId } = session;

  // Fetch the username from Clerk if user is authenticated
  let username: string | undefined;
  if (userId) {
    try {
      const client = await clerkClient();
      const user = await client.users.getUser(userId);
      username = user.username ?? undefined;
    } catch (error) {
      console.error("[TRPC Context] Failed to fetch user from Clerk:", error);
      username = undefined;
    }
  }

  return {
    prisma,
    userId,
    username,
  };
};

/**
 * 2. INITIALIZATION
 *
 * This is where the tRPC API is initialized, connecting the context and transformer. We also parse
 * ZodErrors so that you get typesafety on the frontend if your procedure fails due to validation
 * errors on the backend.
 */
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { ZodError } from "zod";

const t = initTRPC.context<typeof createTRPCContext>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    return {
      ...shape,
      data: {
        ...shape.data,
        zodError:
          error.cause instanceof ZodError ? error.cause.flatten() : null,
      },
    };
  },
});

/**
 * 3. ROUTER & PROCEDURE (THE IMPORTANT BIT)
 *
 * These are the pieces you use to build your tRPC API. You should import these a lot in the
 * "/src/server/api/routers" directory.
 */

/**
 * This is how you create new routers and sub-routers in your tRPC API.
 *
 * @see https://trpc.io/docs/router
 */
export const createTRPCRouter = t.router;

/**
 * Creates a server-side caller for a router. Used in tests to exercise real procedures and
 * middleware without going through HTTP.
 *
 * @see https://trpc.io/docs/server/server-side-calls
 */
export const createCallerFactory = t.createCallerFactory;

/**
 * Public (unauthenticated) procedure
 *
 * This is the base piece you use to build new queries and mutations on your tRPC API. It does not
 * guarantee that a user querying is authorized, but you can still access user session data if they
 * are logged in.
 */
const publicProcedure = t.procedure;

/**
 * Reusable middleware that enforces users are logged in before running the procedure.
 *
 * A real Clerk session always wins. Only when there is no session, NODE_ENV is "development"
 * and DEV_AUTH_BYPASS=true is explicitly set, the request falls back to a local "admin" identity.
 */
const enforceUserIsAuthed = t.middleware(async ({ ctx, next }) => {
  if (ctx.userId) {
    return next({
      ctx: {
        userId: ctx.userId,
        username: ctx.username,
      },
    });
  }

  const devBypassEnabled =
    env.NODE_ENV === "development" && env.DEV_AUTH_BYPASS === true;

  if (!devBypassEnabled) {
    throw new TRPCError({
      code: "UNAUTHORIZED",
    });
  }

  console.warn(
    '[TRPC Auth] DEV_AUTH_BYPASS is enabled: unauthenticated request is acting as "admin". Never enable this outside local development.',
  );

  return next({
    ctx: {
      userId: "admin",
      username: "admin",
    },
  });
});

export const privateProcedure = t.procedure.use(enforceUserIsAuthed);

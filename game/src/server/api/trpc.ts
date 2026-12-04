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
import { auth } from "@clerk/nextjs/server";
import { getUsername } from "@/server/auth/username";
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
export const createTRPCContext = async (_opts: { headers: Headers }) => {
  const { userId, sessionClaims } = await auth();

  // Cached / claim-based: avoids a Clerk API round trip on every request
  const username = await getUsername(userId, sessionClaims);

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

export const GENERIC_ERROR_MESSAGE = "Internal server error";

const t = initTRPC.context<typeof createTRPCContext>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    // Unexpected server errors (e.g. Prisma/database failures) can contain
    // internals, so only a generic message goes to the client in production.
    // The real error is logged server-side by the route handler's onError.
    const isUnexpected = error.code === "INTERNAL_SERVER_ERROR";
    const hideDetails = isUnexpected && env.NODE_ENV === "production";
    const { stack: _stack, ...data } = shape.data;
    return {
      ...shape,
      message: hideDetails ? GENERIC_ERROR_MESSAGE : shape.message,
      data: {
        ...(env.NODE_ENV === "production" ? data : shape.data),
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

/** Server-side caller factory (used for RSC prefetching). */
export const createCallerFactory = t.createCallerFactory;

/**
 * Public (unauthenticated) procedure
 *
 * This is the base piece you use to build new queries and mutations on your tRPC API. It does not
 * guarantee that a user querying is authorized, but you can still access user session data if they
 * are logged in.
 */
const publicProcedure = t.procedure;

/** Reusable middleware that enforces users are logged in before running the procedure. */
const enforceUserIsAuthed = t.middleware(async ({ ctx, next }) => {
  // Two independent switches, so a deploy that only gets NODE_ENV wrong (e.g.
  // `next dev` on a server) does not hand every visitor the admin player
  const devBypass =
    env.NODE_ENV === "development" && env.DEV_AUTH_BYPASS === "1";

  if (!ctx.userId && !devBypass) {
    throw new TRPCError({
      code: "UNAUTHORIZED",
    });
  }

  // With the bypass on, an anonymous request acts as the seeded "admin" player; a
  // signed-in developer keeps their own identity so ownership checks still match
  const useDevAdmin = devBypass && !ctx.userId;

  return next({
    ctx: {
      userId: useDevAdmin ? "admin" : ctx.userId,
      username: useDevAdmin ? "admin" : ctx.username,
    },
  });
});

export const privateProcedure = t.procedure.use(enforceUserIsAuthed);

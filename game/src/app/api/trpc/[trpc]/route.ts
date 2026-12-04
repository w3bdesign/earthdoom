import { fetchRequestHandler } from "@trpc/server/adapters/fetch";

import { env } from "@/env.mjs";
import { createTRPCContext } from "@/server/api/trpc";
import { appRouter } from "@/server/api/root";
import { isCrossOriginWrite } from "@/server/sameOrigin";

const handler = (req: Request) => {
  if (isCrossOriginWrite(req.method, req.headers, req.url)) {
    return new Response(
      JSON.stringify({ error: { message: "Cross-origin request blocked" } }),
      { status: 403, headers: { "content-type": "application/json" } },
    );
  }
  return trpcHandler(req);
};

const trpcHandler = (req: Request) =>
  fetchRequestHandler({
    endpoint: "/api/trpc",
    req,
    router: appRouter,
    createContext: () => createTRPCContext({ headers: req.headers }),
    onError: ({ path, error }) => {
      if (env.NODE_ENV === "development") {
        // Literal format string: a `%` in the path can't be read as a placeholder
        console.error(
          "❌ tRPC failed on %s: %s",
          path ?? "<no-path>",
          error.message,
        );
        return;
      }
      // The client only gets a generic message for these, so keep the details here.
      if (error.code === "INTERNAL_SERVER_ERROR") {
        console.error("tRPC failed on %s:", path ?? "<no-path>", error);
      }
    },
  });

// Next.js route handlers need one export per HTTP method.
// fallow-ignore-next-line duplicate-export-alias
export { handler as GET, handler as POST };

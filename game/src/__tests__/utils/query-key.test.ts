import { getQueryKey } from "@trpc/react-query";
import { createTRPCReact } from "@trpc/react-query";

import type { AppRouter } from "@/server/api/root";
import { trpcQueryKey } from "@/trpc/query-key";

/**
 * The (game) layout reads prefetched data back from the server QueryClient with
 * `trpcQueryKey`. If tRPC ever changes its key format this fails instead of the
 * fleet prefetch silently missing.
 */
describe("trpcQueryKey", () => {
  const api = createTRPCReact<AppRouter>();

  it("matches tRPC's own query key for a procedure + input", () => {
    expect(
      trpcQueryKey(["paUsers", "getPlayerByNick"], { nick: "admin" }),
    ).toEqual(
      getQueryKey(api.paUsers.getPlayerByNick, { nick: "admin" }, "query"),
    );
  });
});

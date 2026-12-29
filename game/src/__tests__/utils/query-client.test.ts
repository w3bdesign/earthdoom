import { dehydrate } from "@tanstack/react-query";

// The factory only needs to hand superjson's functions to React Query, so mock
// superjson and assert that wiring.
vi.mock("superjson", () => ({
  default: {
    serialize: vi.fn((v: unknown) => ({ json: v })),
    deserialize: vi.fn((v: { json: unknown }) => v.json),
  },
}));

import superjson from "superjson";
import { makeQueryClient } from "@/utils/query-client";

describe("makeQueryClient", () => {
  it("keeps the documented polling and freshness defaults", () => {
    const { queries } = makeQueryClient().getDefaultOptions();
    expect(queries).toMatchObject({
      refetchInterval: 60_000,
      refetchIntervalInBackground: true,
      refetchOnWindowFocus: false,
      refetchOnMount: false,
      staleTime: 30_000,
    });
  });

  it("uses superjson for dehydrating (server) and hydrating (client)", () => {
    const { dehydrate: d, hydrate: h } = makeQueryClient().getDefaultOptions();
    expect(d?.serializeData).toBe(superjson.serialize);
    expect(h?.deserializeData).toBe(superjson.deserialize);
  });

  it("leaves out queries still in flight, which would not match on hydration", async () => {
    const server = makeQueryClient();
    void server.prefetchQuery({
      queryKey: ["pending"],
      queryFn: () => new Promise(() => undefined),
    });
    await server.prefetchQuery({ queryKey: ["done"], queryFn: () => 1 });
    const state = dehydrate(server);
    expect(state.queries.map((q) => q.queryKey)).toEqual([["done"]]);
  });
});

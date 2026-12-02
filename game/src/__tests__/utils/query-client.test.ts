import { dehydrate } from "@tanstack/react-query";

// superjson ships ESM only, which this Jest setup does not transform; the factory
// only needs to hand superjson's functions to React Query, so assert that wiring.
jest.mock("superjson", () => ({
  __esModule: true,
  default: {
    serialize: jest.fn((v: unknown) => ({ json: v })),
    deserialize: jest.fn((v: { json: unknown }) => v.json),
  },
}));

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
    const superjson = jest.requireMock<{
      default: { serialize: unknown; deserialize: unknown };
    }>("superjson").default;
    const { dehydrate: d, hydrate: h } = makeQueryClient().getDefaultOptions();
    expect(d?.serializeData).toBe(superjson.serialize);
    expect(h?.deserializeData).toBe(superjson.deserialize);
  });

  it("dehydrates queries still in flight so pages can stream them", () => {
    const server = makeQueryClient();
    void server.prefetchQuery({
      queryKey: ["pending"],
      queryFn: () => new Promise(() => undefined),
    });
    const state = dehydrate(server);
    expect(state.queries.map((q) => q.queryKey)).toContainEqual(["pending"]);
  });
});

/**
 * The tRPC v11 React Query key for a query procedure: `[path, { input, type }]`.
 * Used on the server to read prefetched data back out of the QueryClient.
 * `query-key.test.ts` pins this against tRPC's own `getQueryKey`.
 */
export const trpcQueryKey = (path: readonly string[], input: unknown) =>
  [path, { input, type: "query" }] as const;

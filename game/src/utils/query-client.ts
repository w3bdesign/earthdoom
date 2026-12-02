import {
  QueryClient,
  defaultShouldDehydrateQuery,
} from "@tanstack/react-query";
import superjson from "superjson";

/**
 * One factory for every QueryClient (browser, SSR and RSC prefetch) so the cache
 * behaves the same everywhere.
 */
export const makeQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        refetchOnMount: false, // Don't refetch on mount to avoid loading spinners
        refetchOnWindowFocus: false,
        refetchInterval: 1000 * 60, // Refetch every 60 seconds
        refetchIntervalInBackground: true, // Keep fetching even when tab is in background
        staleTime: 1000 * 30, // Consider data fresh for 30 seconds (also stops a refetch right after hydration)
        gcTime: 1000 * 60 * 2, // Keep cached data for 2 minutes
      },
      dehydrate: {
        serializeData: superjson.serialize,
        // Also send queries still in flight so pages can stream them
        shouldDehydrateQuery: (query) =>
          defaultShouldDehydrateQuery(query) ||
          query.state.status === "pending",
      },
      hydrate: {
        deserializeData: superjson.deserialize,
      },
    },
  });

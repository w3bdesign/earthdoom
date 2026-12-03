/**
 * This is the client-side entrypoint for your tRPC API. It creates the `api` object which
 * contains your type-safe React Query hooks. The provider lives in `@/utils/trpc-provider`.
 */
import { createTRPCReact } from "@trpc/react-query";

import { type AppRouter } from "@/server/api/root";

/** A set of type-safe react-query hooks for your tRPC API. */
export const api = createTRPCReact<AppRouter>();

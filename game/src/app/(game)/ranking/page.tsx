import { getViewer, HydrateClient, trpc } from "@/trpc/server";

import RankingView from "./_components/RankingView";

/** Starts the page query on the server and streams it to the client view. */
export default async function RankingPage() {
  const viewer = await getViewer();
  if (viewer) void trpc.paUsers.getAll.prefetch();

  return (
    <HydrateClient>
      <RankingView />
    </HydrateClient>
  );
}

import { getViewer, HydrateClient, trpc } from "@/trpc/server";

import ContNewsView from "./_components/ContNewsView";

/** Starts the page query on the server and streams it to the client view. */
export default async function ContnewsPage() {
  const viewer = await getViewer();
  if (viewer)
    void trpc.paUsers.getContinentIncoming.prefetch({ nick: viewer.nick });

  return (
    <HydrateClient>
      <ContNewsView />
    </HydrateClient>
  );
}

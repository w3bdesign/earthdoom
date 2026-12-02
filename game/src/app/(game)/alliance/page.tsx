import { getViewer, HydrateClient, trpc } from "@/trpc/server";

import AllianceView from "./_components/AllianceView";

/** Starts the page query on the server and streams it to the client view. */
export default async function AlliancePage() {
  const viewer = await getViewer();
  if (viewer) void trpc.paTag.getAll.prefetch();

  return (
    <HydrateClient>
      <AllianceView />
    </HydrateClient>
  );
}

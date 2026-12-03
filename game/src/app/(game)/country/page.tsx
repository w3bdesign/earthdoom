import { getViewer, HydrateClient, trpc } from "@/trpc/server";

import CountryView from "./_components/CountryView";

/** Starts the page query on the server and streams it to the client view. */
export default async function CountryPage() {
  const viewer = await getViewer();
  if (viewer) void trpc.paUsers.getAll.prefetch();

  return (
    <HydrateClient>
      <CountryView />
    </HydrateClient>
  );
}

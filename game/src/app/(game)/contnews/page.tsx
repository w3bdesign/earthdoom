import type { Metadata } from "next";

import { getViewer, HydrateClient, trpc } from "@/trpc/server";

import ContNewsView from "./_components/ContNewsView";

export const metadata: Metadata = { title: "Continent news" };

/** Loads the page query on the server, so the first render has its data. */
export default async function ContnewsPage() {
  const viewer = await getViewer();
  if (viewer)
    await trpc.paUsers.getContinentIncoming.prefetch({ nick: viewer.nick });

  return (
    <HydrateClient>
      <ContNewsView />
    </HydrateClient>
  );
}

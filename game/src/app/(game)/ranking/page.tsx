import type { Metadata } from "next";

import { getViewer, HydrateClient, trpc } from "@/trpc/server";

import RankingView from "./_components/RankingView";

export const metadata: Metadata = { title: "Ranking" };

/** Loads the page query on the server, so the first render has its data. */
export default async function RankingPage() {
  const viewer = await getViewer();
  if (viewer) await trpc.paUsers.getAll.prefetch();

  return (
    <HydrateClient>
      <RankingView />
    </HydrateClient>
  );
}

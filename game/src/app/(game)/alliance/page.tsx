import type { Metadata } from "next";

import { getViewer, HydrateClient, trpc } from "@/trpc/server";

import AllianceView from "./_components/AllianceView";

export const metadata: Metadata = { title: "Alliance" };

/** Loads the page query on the server, so the first render has its data. */
export default async function AlliancePage() {
  const viewer = await getViewer();
  if (viewer) await trpc.paTag.getAll.prefetch();

  return (
    <HydrateClient>
      <AllianceView />
    </HydrateClient>
  );
}

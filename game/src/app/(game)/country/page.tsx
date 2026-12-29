import type { Metadata } from "next";

import { getViewer, HydrateClient, trpc } from "@/trpc/server";

import CountryView from "./_components/CountryView";

export const metadata: Metadata = { title: "Country" };

/** Loads the page query on the server, so the first render has its data. */
export default async function CountryPage() {
  const viewer = await getViewer();
  if (viewer) await trpc.paUsers.getAll.prefetch();

  return (
    <HydrateClient>
      <CountryView />
    </HydrateClient>
  );
}

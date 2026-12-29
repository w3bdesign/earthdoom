import type { Metadata } from "next";

import { getViewer, HydrateClient, trpc } from "@/trpc/server";

import NewsView from "./_components/NewsView";

export const metadata: Metadata = { title: "News" };

/** Loads the page query on the server, so the first render has its data. */
export default async function NewsPage() {
  const viewer = await getViewer();
  if (viewer)
    await trpc.paNews.getAllNewsByUserId.prefetch({ nick: viewer.nick });

  return (
    <HydrateClient>
      <NewsView />
    </HydrateClient>
  );
}

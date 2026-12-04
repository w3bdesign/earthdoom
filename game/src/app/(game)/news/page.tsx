import { getViewer, HydrateClient, trpc } from "@/trpc/server";

import NewsView from "./_components/NewsView";

/** Starts the page query on the server and streams it to the client view. */
export default async function NewsPage() {
  const viewer = await getViewer();
  if (viewer)
    void trpc.paNews.getAllNewsByUserId.prefetch({ nick: viewer.nick });

  return (
    <HydrateClient>
      <NewsView />
    </HydrateClient>
  );
}

import { getViewer, HydrateClient, trpc } from "@/trpc/server";

import MailView from "./_components/MailView";

type SearchParams = Promise<{ nick?: string | string[] }>;

/** Streams the inbox and sent mail from the server; `?nick=` opens a new mail to that player. */
export default async function MailPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const [viewer, { nick }] = await Promise.all([getViewer(), searchParams]);
  if (viewer) {
    void trpc.paMail.getAllMailByNick.prefetch({ nick: viewer.nick });
    void trpc.paMail.getSentMailByNick.prefetch({ nick: viewer.nick });
  }

  return (
    <HydrateClient>
      <MailView recipientNick={typeof nick === "string" ? nick : undefined} />
    </HydrateClient>
  );
}

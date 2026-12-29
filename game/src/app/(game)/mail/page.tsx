import type { Metadata } from "next";

import { getViewer, HydrateClient, trpc } from "@/trpc/server";

import MailView from "./_components/MailView";

export const metadata: Metadata = { title: "Mail" };

type SearchParams = Promise<{ nick?: string | string[] }>;

/** Loads the inbox and sent mail on the server; `?nick=` opens a new mail to that player. */
export default async function MailPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const [viewer, { nick }] = await Promise.all([getViewer(), searchParams]);
  if (viewer) {
    await Promise.all([
      trpc.paMail.getAllMailByNick.prefetch({ nick: viewer.nick }),
      trpc.paMail.getSentMailByNick.prefetch({ nick: viewer.nick }),
    ]);
  }

  return (
    <HydrateClient>
      <MailView recipientNick={typeof nick === "string" ? nick : undefined} />
    </HydrateClient>
  );
}

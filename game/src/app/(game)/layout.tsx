import type { ReactNode } from "react";

import {
  getShellQueryClient,
  getViewer,
  HydrateShell,
  shellTrpc as trpc,
} from "@/trpc/server";
import { trpcQueryKey } from "@/trpc/query-key";
import type { PaPlayer } from "@/types/player";

import GameGate from "./GameGate";

/**
 * Prefetches what every game page shows (the player, resource bar alerts, unread
 * mail, fleet status) on the server, so a hard load renders real content instead of
 * a skeleton after a chain of client requests.
 *
 * Shared layouts are not re-rendered on client-side navigation, so this runs only on
 * hard loads; afterwards the client cache (and its 60 s polling) takes over.
 */
async function prefetchShell(nick: string) {
  const playerInput = { nick };

  await Promise.all([
    trpc.paUsers.getPlayerByNick.prefetch(playerInput),
    trpc.paMail.getUnseenMailByUserId.prefetch({ nick }),
    trpc.paUsers.getHostiles.prefetch({ nick }),
    trpc.paUsers.getFriendlies.prefetch({ nick }),
  ]);

  // Fleet status depends on the player's war/def targets
  const player = getShellQueryClient().getQueryData<PaPlayer | null>(
    trpcQueryKey(["paUsers", "getPlayerByNick"], playerInput),
  );
  if (!player) return;

  await Promise.all([
    trpc.paUsers.getAttackedPlayer.prefetch({ Warid: player.war }),
    trpc.paUsers.getDefendedPlayer.prefetch({ Defid: player.def }),
  ]);
}

export default async function GameLayout({
  children,
}: {
  children: ReactNode;
}) {
  const viewer = await getViewer();
  if (viewer) await prefetchShell(viewer.nick);

  return (
    <HydrateShell>
      <GameGate>{children}</GameGate>
    </HydrateShell>
  );
}

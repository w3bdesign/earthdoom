import { useCallback } from "react";
import { useUser } from "@clerk/nextjs";

import { api } from "@/utils/api";

type Utils = ReturnType<typeof api.useUtils>;

/**
 * What each data page loads. Shell data (player, header, unread mail) is already
 * cached by the (game) layout, so only page-specific queries are listed.
 */
const PREFETCH_BY_HREF: Record<string, (utils: Utils, nick: string) => unknown> =
  {
    "/mail": (utils, nick) => utils.paMail.getAllMailByNick.prefetch({ nick }),
    "/news": (utils, nick) => utils.paNews.getAllNewsByUserId.prefetch({ nick }),
    "/contnews": (utils, nick) =>
      utils.paUsers.getContinentIncoming.prefetch({ nick }),
    "/ranking": (utils) => utils.paUsers.getAll.prefetch(),
    "/country": (utils) => utils.paUsers.getAll.prefetch(),
    "/alliance": (utils) => utils.paTag.getAll.prefetch(),
  };

/**
 * Returns a handler that warms the cache for a page when the player shows intent
 * to open it (hover, focus, touch). `prefetch` respects `staleTime`, so data that
 * is still fresh is not fetched again.
 */
export const usePrefetchForHref = () => {
  const utils = api.useUtils();
  const { user } = useUser();
  const nick = user?.username;

  return useCallback(
    (href: string) => {
      const prefetch = PREFETCH_BY_HREF[href];
      if (!prefetch || !nick) return;
      void prefetch(utils, nick);
    },
    [utils, nick],
  );
};

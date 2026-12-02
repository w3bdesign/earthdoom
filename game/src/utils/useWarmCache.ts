import { useEffect } from "react";

import { api } from "@/utils/api";

/**
 * Prefetches the data every game page needs once the player is known, so that
 * navigating to a page renders it straight from the cache instead of a skeleton.
 *
 * The inputs must match the ones the pages pass to `useQuery`, otherwise the cache
 * entries won't be shared.
 *
 * @param nick - The signed-in player's nick (empty string when unknown)
 */
export const useWarmCache = (nick: string) => {
  const utils = api.useUtils();

  useEffect(() => {
    if (!nick) return;

    const warm = () => {
      void Promise.allSettled([
        utils.paUsers.getPlayerByNick.prefetch({ nick }),
        utils.paNews.getAllNewsByUserId.prefetch({ nick }),
        utils.paMail.getAllMailByNick.prefetch({ nick }),
        utils.paUsers.getAll.prefetch(),
        utils.paTag.getAll.prefetch(),
      ]);
    };

    // Don't compete with the current page's own requests
    if (typeof window !== "undefined" && "requestIdleCallback" in window) {
      const id = window.requestIdleCallback(warm, { timeout: 2000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = setTimeout(warm, 500);
    return () => clearTimeout(id);
  }, [nick, utils]);
};

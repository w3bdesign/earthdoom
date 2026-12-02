import React from "react";

import { ToastComponent } from "@/components/ui";
import MessageTable from "@/components/ui/tables/MessageTable";

import type { FC } from "react";
import type { PaNews } from "@prisma/client";

import { api } from "@/utils/api";
import { applyOptimistic } from "@/utils/optimistic";

interface INewsTableProps {
  isDeletingAll: boolean;
  news: PaNews[];
  /** Owner of the news feed: the cache key for the optimistic delete */
  nick: string;
}

const NewsTable: FC<INewsTableProps> = ({ news, isDeletingAll, nick }) => {
  const ctx = api.useUtils();

  const { mutate: deleteSingleNews, isPending: isDeleting } =
    api.paNews.deleteSingleNews.useMutation({
      // Optimistic: the row disappears immediately
      onMutate: async ({ id }) => {
        const rollback = await applyOptimistic(
          ctx.paNews.getAllNewsByUserId,
          { nick },
          (old) => ({ news: old.news.filter((item) => item.id !== id) }),
        );
        return { rollback };
      },
      onSuccess: () => {
        ToastComponent({ message: "News deleted", type: "success" });
      },
      onError: (_error, _variables, context) => {
        context?.rollback();
        ToastComponent({ message: "Database error", type: "error" });
      },
      onSettled: async () => {
        await ctx.paNews.getAllNewsByUserId.invalidate();
      },
    });

  const isOnlyCombatReport = news.every(
    ({ header }) => header === "Combat report",
  );

  if (isOnlyCombatReport) {
    return (
      <p className="px-4 py-6 text-sm text-muted">No general news to display</p>
    );
  }

  return (
    <MessageTable
      items={news}
      timeColumnLabel="Time"
      isDeleting={isDeleting || isDeletingAll}
      onDelete={(id) => deleteSingleNews({ id })}
      filterRow={(item) => item.header !== "Combat report"}
    />
  );
};

export default NewsTable;

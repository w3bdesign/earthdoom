"use client";

import { useState } from "react";
import { format } from "date-fns";
import { useUser } from "@clerk/nextjs";

import type { PaNews } from "@/generated/prisma/browser";

import { api } from "@/utils/api";
import { applyOptimistic, optimisticFeedback } from "@/utils/optimistic";

import { Layout } from "@/components/common/Layout";
import LoadingSpinner from "@/components/common/Loader/LoadingSpinner";
import NewsTable from "@/components/features/News/NewsTable";
import { PageSkeleton } from "@/components/ui/Skeleton";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import ConfirmDialog from "@/components/ui/ConfirmDialog";
import { Button } from "@/components/ui";
import { CombatReport } from "@/components/features/News";
import { isJSON } from "@/utils/functions";

interface IRenderContentProps {
  news: PaNews[];
}

interface Combatants {
  [key: string]: {
    total: number;
    lost: string;
  };
}

interface Yours {
  [key: string]: string | number;
}

interface Land {
  [key: string]: string | number;
}

interface CombatReport {
  title: string;
  defenders: Combatants;
  attackers: Combatants;
  yours: Yours;
  land: Land;
  time: string;
}

/**
 * Renders news based on isLoading, paNews, and isDeletingAll.
 *
 * @param {boolean} isLoading - a flag to indicate whether the news is currently being loaded or not
 * @param {IRenderContentProps} paNews - the news to be rendered
 * @param {boolean} isDeletingAll - a flag to indicate whether all news is currently being deleted or not
 * @return {JSX.Element} the rendered news based on the provided flags and news data
 */
const renderNews = (
  isLoading: boolean,
  paNews: IRenderContentProps,
  isDeletingAll: boolean,
  nick: string,
) => {
  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-6">
        <LoadingSpinner />
      </div>
    );
  }

  const { news } = paNews;

  if (news.length > 0) {
    return <NewsTable isDeletingAll={isDeletingAll} news={news} nick={nick} />;
  }

  return <p className="px-4 py-6 text-sm text-muted">No news to report</p>;
};

/**
 * Renders the News component that displays news and combat reports.
 *
 * @return {JSX.Element} The News component.
 */
const News = () => {
  const ctx = api.useUtils();
  const { user, isSignedIn } = useUser();
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const nick = (isSignedIn && user.username) || "";

  const { data: paNews, isLoading } = api.paNews.getAllNewsByUserId.useQuery(
    { nick },
    { enabled: !!nick },
  );

  const { data: paPlayer } = api.paUsers.getPlayerByNick.useQuery(
    { nick },
    { enabled: !!nick },
  );

  const { mutate: deleteAllNews, isPending: isDeletingAll } =
    api.paNews.deleteAllNews.useMutation({
      // Optimistic: the list empties immediately
      onMutate: async ({ nick }) => {
        const rollback = await applyOptimistic(
          ctx.paNews.getAllNewsByUserId,
          { nick },
          () => ({ news: [] }),
        );
        return { rollback };
      },
      ...optimisticFeedback({
        success: "News deleted",
        settle: () => ctx.paNews.getAllNewsByUserId.invalidate(),
      }),
    });

  if (!nick) {
    return null;
  }

  if (!paNews || !paPlayer) {
    return (
      <Layout>
        <PageSkeleton />
      </Layout>
    );
  }

  const combatReports = paNews.news.map((report) => {
    const date = new Date(report.time * 1000);
    const formattedDate = format(date, "dd/MM-yyyy HH:mm:ss");
    const isJsonString = isJSON(report.news);

    if (isJsonString) {
      const news: CombatReport = JSON.parse(report.news) as CombatReport;

      if (news.title !== "Combat report") {
        return;
      }

      return {
        id: report.id,
        title: news.title,
        defenders: news.defenders,
        attackers: news.attackers,
        yours: news.yours,
        land: news.land,
        time: formattedDate,
      };
    }
  });

  return (
    <>
      <Layout paPlayer={paPlayer}>
        <PageHeader
          title="News"
          actions={
            paNews &&
            paNews.news.length > 0 && (
              <Button
                disabled={isDeletingAll}
                variant="danger"
                onClick={() => setConfirmingDelete(true)}
              >
                Delete all
              </Button>
            )
          }
        />
        <div className="flex flex-col gap-4">
          <Panel flush>
            {paNews && renderNews(isLoading, paNews, isDeletingAll, nick)}
          </Panel>
          {combatReports &&
            combatReports.map((report) => {
              if (!report?.title) return null;
              const { id, ...content } = report;
              return <CombatReport key={id} {...content} />;
            })}
        </div>
        {confirmingDelete && (
          <ConfirmDialog
            title="Delete all news?"
            message="This also deletes your combat reports. It can not be undone."
            confirmText="Delete"
            onConfirm={() => deleteAllNews({ nick })}
            onClose={() => setConfirmingDelete(false)}
          />
        )}
      </Layout>
    </>
  );
};

export default News;

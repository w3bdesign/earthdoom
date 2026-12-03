"use client";

import { api } from "@/utils/api";
import { usePlayerData } from "@/utils/usePlayerData";

import { Layout } from "@/components/common/Layout";
import { PageHeader, RenderIncoming } from "@/components/ui";

/**
 * Returns a Next.js page component that displays incoming continent news for a signed-in user.
 *
 * @return {JSX.Element} A React component that renders incoming continent news.
 */
const ContNews = () => {
  const { paPlayer, user, isAuthenticated } = usePlayerData();

  const { data: paNews, isLoading } = api.paUsers.getContinentIncoming.useQuery(
    { nick: user?.username ?? "" },
    { enabled: isAuthenticated },
  );

  if (!isAuthenticated || !paPlayer) {
    return null;
  }

  return (
    <>
      <Layout paPlayer={paPlayer}>
        <PageHeader
          title="Continent news"
          description="Attacks and defence fleets heading for players in your continent."
        />
        <RenderIncoming
          isLoading={isLoading}
          hostiles={paNews?.hostiles}
          friendlies={paNews?.friendly}
        />
      </Layout>
    </>
  );
};

export default ContNews;

"use client";

import { api } from "@/utils/api";
import { usePlayerData } from "@/utils/usePlayerData";

import { Layout } from "@/components/common/Layout";
import Alliance from "@/components/features/Alliance";
import { PageSkeleton } from "@/components/ui/Skeleton";

/**
 * Renders the Alliance page if the user is signed in and has a username.
 *
 * @return {JSX.Element} The rendered Alliance page.
 */
const AlliancePage = () => {
  const { paPlayer, isAuthenticated } = usePlayerData();

  const { data: paTag, isLoading } = api.paTag.getAll.useQuery(undefined, {
    enabled: isAuthenticated,
  });

  if (!isAuthenticated) {
    return null;
  }

  if (!paPlayer) {
    return (
      <Layout>
        <PageSkeleton />
      </Layout>
    );
  }

  return (
    <>
      <Layout paPlayer={paPlayer}>
        {isLoading && <PageSkeleton />}
        {paPlayer && paTag && <Alliance paPlayer={paPlayer} paTag={paTag} />}
      </Layout>
    </>
  );
};

export default AlliancePage;

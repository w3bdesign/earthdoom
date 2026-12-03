"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useUser } from "@clerk/nextjs";

import LoadingSpinner from "@/components/common/Loader/LoadingSpinner";

import { api } from "@/utils/api";
import { getSafeRedirect } from "@/utils/safeRedirect";

import SignInForm from "./SignInForm";

const RedirectingLayout = () => (
  <div className="mt-12">
    <LoadingSpinner />
  </div>
);

const getRedirectDestination = (hasExistingPlayer: boolean): string => {
  if (!hasExistingPlayer) return "/addUser";
  return (
    getSafeRedirect(window.location.search, window.location.origin) ?? "/"
  );
};

const usePlayerQuery = (username: string | null | undefined) =>
  api.paUsers.getPlayerByNick.useQuery(
    { nick: username || "" },
    { enabled: !!username },
  );

/**
 * Sign-in for signed-out visitors (the server page already redirects visitors who
 * arrive signed in). Shows Earth Doom's own form, which renders straight away, so
 * there is no loading placeholder. Once the visitor signs in, they are sent to
 * `redirect_url` (or the home page) or, without a player yet, to addUser.
 */
const SignInPanel = () => {
  const router = useRouter();
  const { user } = useUser();
  const { data: paPlayer, isLoading: isPlayerLoading } = usePlayerQuery(
    user?.username,
  );
  const hasExistingPlayer = !!paPlayer?.id;

  useEffect(() => {
    if (!user || isPlayerLoading) return;
    void router.push(getRedirectDestination(hasExistingPlayer));
  }, [user, isPlayerLoading, hasExistingPlayer, router]);

  if (user) return <RedirectingLayout />;

  return <SignInForm />;
};

export default SignInPanel;

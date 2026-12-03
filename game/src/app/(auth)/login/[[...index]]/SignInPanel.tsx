"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { ClerkLoading, SignIn, useUser } from "@clerk/nextjs";

import LoadingSpinner from "@/components/common/Loader/LoadingSpinner";
import Skeleton from "@/components/ui/Skeleton";

import { api } from "@/utils/api";
import { getSafeRedirect } from "@/utils/safeRedirect";

/**
 * Same footprint as Clerk's sign-in card (25rem wide), shown while Clerk's
 * script loads so the form appears in place instead of after a spinner.
 */
const SignInPlaceholder = () => (
  <div role="status" aria-live="polite" className="w-full max-w-[25rem]">
    <span className="sr-only">Loading sign-in...</span>
    <Skeleton className="h-[28rem] w-full" />
  </div>
);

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
 * Embedded Clerk sign-in for signed-out visitors (the server page already
 * redirects visitors who arrive signed in). Once the visitor signs in here, they
 * are sent to `redirect_url` (or the home page) or, without a player yet, to addUser.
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

  return (
    <>
      <ClerkLoading>
        <SignInPlaceholder />
      </ClerkLoading>
      <SignIn path="/login" routing="path" signUpUrl="/register" />
    </>
  );
};

export default SignInPanel;

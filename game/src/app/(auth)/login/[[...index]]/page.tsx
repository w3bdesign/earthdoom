"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { SignIn, useUser } from "@clerk/nextjs";

import { Layout } from "@/components/common/Layout";
import LoadingSpinner from "@/components/common/Loader/LoadingSpinner";

import { api } from "@/utils/api";
import { getSafeRedirect } from "@/utils/safeRedirect";

const LoadingLayout = () => (
  <Layout>
    <div className="container mb-6 flex flex-col items-center justify-center">
      <div className="mt-12">
        <LoadingSpinner />
      </div>
    </div>
  </Layout>
);

const SignInLayout = () => (
  <Layout>
    <div className="mt-6 flex h-[55vh] items-center justify-center">
      <SignIn path="/login" routing="path" signUpUrl="/register" />
    </div>
  </Layout>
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
 * Renders the Login page.
 * Signed-out visitors get the embedded Clerk sign-in; signed-in users are
 * redirected to `redirect_url` (or the home page) or, without a player yet, to addUser.
 *
 * @return {JSX.Element} The Login page component.
 */
// fallow-ignore-next-line complexity
const Login = () => {
  const router = useRouter();
  const { user, isLoaded: isUserLoaded } = useUser();
  const { data: paPlayer, isLoading: isPlayerLoading } = usePlayerQuery(
    user?.username,
  );

  const isReady = isUserLoaded && !isPlayerLoading;
  const hasExistingPlayer = !!paPlayer?.id;

  useEffect(() => {
    if (!isReady || !user) return;
    void router.push(getRedirectDestination(hasExistingPlayer));
  }, [user, isReady, hasExistingPlayer, router]);

  if (isUserLoaded && !user) return <SignInLayout />;

  return <LoadingLayout />;
};

export default Login;

"use client";

import { useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useUser } from "@clerk/nextjs";

import { Layout } from "@/components/common/Layout";
import { ToastComponent } from "@/components/ui";

import { api } from "@/utils/api";

const REDIRECT_DELAY_MS = 2000;

const delay = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

const showError = (message: string) => {
  ToastComponent({ message, type: "error" });
};

const useCreatePlayerMutation = () => {
  const router = useRouter();

  return api.paUsers.createPlayer.useMutation({
    onSuccess: async () => {
      ToastComponent({ message: "Player created", type: "success" });
      await delay(REDIRECT_DELAY_MS);
      router.push("/");
    },
    onError: (error) => {
      console.error("Error creating player:", error);
      showError("Error creating player");
    },
  });
};

const isUserReady = (
  user: { id?: string; username?: string | null } | null | undefined,
): user is { id: string; username: string } => !!(user?.id && user?.username);

const LOOKUP_ERROR_MESSAGE = "Could not load your player, please try again.";

const getStatusMessage = (isLoading: boolean): string =>
  isLoading ? "Checking existing player..." : "Creating player...";

/**
 * Renders a page for creating a player and creates a new player for the logged in user.
 *
 * @return {JSX.Element} The page component for creating a player.
 */
const AddUser = () => {
  const { user } = useUser();
  const router = useRouter();
  const { mutate } = useCreatePlayerMutation();

  const {
    data: existingPlayer,
    isLoading,
    isError,
    refetch,
  } = api.paUsers.getPlayerByNick.useQuery(
    { nick: user?.username || "" },
    { enabled: !!user?.username },
  );

  const createPlayer = useCallback(async () => {
    if (!isUserReady(user)) return;
    if (existingPlayer) {
      router.push("/");
      return;
    }
    // Only create a player once the lookup has confirmed there is none. A failed
    // lookup (e.g. database unavailable) must never be treated as "no player".
    if (!isLoading && !isError && existingPlayer === null) {
      mutate({ nick: user.username });
    }
  }, [user, existingPlayer, isLoading, isError, mutate, router]);

  useEffect(() => {
    createPlayer().catch((error) => {
      console.error("Error in createPlayer:", error);
      showError("Error creating player");
    });
  }, [createPlayer]);

  return (
    <Layout>
      <div className="container mb-6 flex flex-col items-center justify-center text-white">
        <div className="relative flex flex-col justify-center overflow-hidden bg-neutral-900 p-6">
          <h1 className="text-center text-2xl">Create player</h1>
          {isError ? (
            <div className="relative flex flex-col items-center gap-4 py-4 sm:mx-auto">
              <p>{LOOKUP_ERROR_MESSAGE}</p>
              <button
                type="button"
                className="rounded bg-neutral-700 px-4 py-2 hover:bg-neutral-600"
                onClick={() => void refetch()}
              >
                Try again
              </button>
            </div>
          ) : (
            <div className="relative py-4 sm:mx-auto">
              {getStatusMessage(isLoading)}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
};

export default AddUser;

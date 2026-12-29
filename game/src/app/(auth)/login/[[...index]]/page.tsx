import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

import { getViewer, trpc } from "@/trpc/server";
import { getSafeRedirect } from "@/utils/safeRedirect";

import SignInPanel from "./SignInPanel";

export const metadata: Metadata = { title: "Sign in" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** The origin the visitor used, so `redirect_url` can be checked as same-origin. */
const getRequestOrigin = async (): Promise<string> => {
  const requestHeaders = await headers();
  const host =
    requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const proto =
    requestHeaders.get("x-forwarded-proto")?.split(",")[0]?.trim() ?? "https";
  return `${proto}://${host ?? ""}`;
};

const getRedirectSearch = async (searchParams: SearchParams) => {
  const raw = (await searchParams).redirect_url;
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value
    ? `?${new URLSearchParams({ redirect_url: value }).toString()}`
    : "";
};

/** The viewer's player, or undefined if the lookup failed (the client then decides). */
const findPlayer = async (nick: string) => {
  try {
    return await trpc.paUsers.getPlayerByNick({ nick });
  } catch {
    return undefined;
  }
};

/**
 * Login page. Auth is decided on the server: signed-in visitors are redirected
 * before anything renders, so signed-out visitors get the sign-in form straight
 * away instead of a spinner while Clerk works out that nobody is signed in.
 */
export default async function LoginPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const viewer = await getViewer();

  if (viewer) {
    const player = await findPlayer(viewer.nick);
    if (player === null) redirect("/addUser");
    if (player) {
      const destination = getSafeRedirect(
        await getRedirectSearch(searchParams),
        await getRequestOrigin(),
      );
      redirect(destination ?? "/");
    }
  }

  return <SignInPanel />;
}

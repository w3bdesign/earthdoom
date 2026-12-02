import { clerkClient } from "@clerk/nextjs/server";

// Short TTL bounds how long a username change in Clerk can go unnoticed
const TTL_MS = 60 * 1000;
const MAX_ENTRIES = 1000;

/**
 * Cross-request cache of Clerk usernames, keyed by Clerk userId. It holds no
 * per-request state, only an id → username mapping that is the same for every request.
 */
const cache = new Map<string, { username: string; expires: number }>();

/** Clears the cache (tests). */
export const clearUsernameCache = () => cache.clear();

type Claims = Record<string, unknown> | null | undefined;

/**
 * Returns the Clerk username for a user id.
 *
 * 1. If the session token carries a `username` claim (Clerk dashboard → Sessions →
 *    customize session token: `{"username": "{{user.username}}"}`), no network call is made.
 * 2. Otherwise the Clerk API is called once per user per minute. Missing usernames
 *    are never cached, so a brand-new account is picked up on its next request.
 */
export async function getUsername(
  userId: string | null | undefined,
  sessionClaims?: Claims,
): Promise<string | undefined> {
  if (!userId) return undefined;

  const claim = sessionClaims?.username;
  if (typeof claim === "string" && claim) return claim;

  const now = Date.now();
  const hit = cache.get(userId);
  if (hit && hit.expires > now) return hit.username;

  try {
    const client = await clerkClient();
    const user = await client.users.getUser(userId);
    const username = user.username ?? undefined;
    if (!username) return undefined;
    if (cache.size >= MAX_ENTRIES) {
      // Drop the oldest entry (Map keeps insertion order)
      const oldest = cache.keys().next().value;
      if (oldest !== undefined) cache.delete(oldest);
    }
    cache.set(userId, { username, expires: now + TTL_MS });
    return username;
  } catch (error) {
    console.error("[auth] Failed to fetch user from Clerk:", error);
    return undefined;
  }
}

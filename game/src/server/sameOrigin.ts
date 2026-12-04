type HeaderGetter = { get(name: string): string | null };

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

const hostOf = (value: string): string | null => {
  try {
    return new URL(value).host.toLowerCase();
  } catch {
    return null;
  }
};

/**
 * True when a state-changing request was sent by a page on another origin.
 *
 * Clerk's SameSite cookies already stop other *sites*, but the blog
 * (www.earthdoom.com) is the same site as the game, so a page there could still
 * post to the API with the player's cookies. Browsers always send `Origin` on
 * POST; a request without one comes from a non-browser client, which has no
 * victim cookies to ride on, so it is let through to the normal auth checks.
 */
export const isCrossOriginWrite = (
  method: string,
  headers: HeaderGetter,
  requestUrl: string,
): boolean => {
  if (SAFE_METHODS.has(method.toUpperCase())) return false;

  if (headers.get("sec-fetch-site") === "cross-site") return true;

  const origin = headers.get("origin");
  if (origin === null) return false;
  // `Origin: null` comes from sandboxed frames, data: URLs and similar
  const originHost = hostOf(origin);
  if (!originHost) return true;

  // Behind a proxy the public host may only be in x-forwarded-host
  const forwarded = headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const allowed = [forwarded, headers.get("host"), hostOf(requestUrl)]
    .filter((host): host is string => !!host)
    .map((host) => host.toLowerCase());

  return !allowed.includes(originHost);
};

/**
 * Returns the same-origin path from `?redirect_url=` (set by Clerk when a
 * signed-out user hits a protected page), or null if it is missing or external.
 */
export const getSafeRedirect = (
  search: string,
  origin: string,
): string | null => {
  const raw = new URLSearchParams(search).get("redirect_url");
  if (!raw) return null;
  try {
    const url = new URL(raw, origin);
    if (url.origin !== origin) return null;
    const path = `${url.pathname}${url.search}${url.hash}`;
    // A same-origin URL can still resolve to a protocol-relative path, e.g.
    // `/.//evil.example` -> pathname `//evil.example`, which a browser (and
    // Next's redirect()) treats as another host. Only a single leading slash is safe.
    if (!path.startsWith("/") || path.startsWith("//")) return null;
    return path.startsWith("/login") ? null : path;
  } catch {
    return null;
  }
};

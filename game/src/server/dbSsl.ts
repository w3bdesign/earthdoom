const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/**
 * TLS setting for the node-postgres connection.
 *
 * Prisma 6's engine used TLS whenever the server offered it; node-postgres only
 * does when asked. Hosted databases (e.g. Render's external URL) refuse
 * unencrypted connections, which surfaces as Prisma P1010 "User was denied
 * access". So TLS (with certificate verification) is on by default, except for
 * a database on this machine.
 *
 * An `sslmode` in the URL still wins (node-postgres applies URL options last),
 * e.g. `?sslmode=disable` for a local Docker database or `?sslmode=no-verify`.
 */
export const getDbSsl = (connectionString: string): boolean =>
  !LOCAL_HOSTS.has(new URL(connectionString).hostname);

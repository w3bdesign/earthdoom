/**
 * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation.
 * This is especially useful for Docker builds.
 */
if (!process.env.SKIP_ENV_VALIDATION) {
  await import("./src/env.mjs");
}

/**
 * Sent with every response. A full script CSP is deliberately left out: Clerk
 * loads its own scripts and frames, and that policy needs testing on the live site.
 */
const SECURITY_HEADERS = [
  // Nobody may frame the game (clickjacking on attack/send buttons)
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=31536000; includeSubDomains",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
];

/** @type {import("next").NextConfig} */
const config = {
  reactStrictMode: true,
  poweredByHeader: false,
  async headers() {
    return [
      { source: "/:path*", headers: SECURITY_HEADERS },
      // Lets the blog (www.earthdoom.com, same site but another origin) prerender the
      // login page before a visitor clicks "Play now"; Chrome drops such a prerender
      // unless the page opts in. See speculationRules in blog/…/BaseHead.astro.
      {
        source: "/login/:path*",
        headers: [{ key: "Supports-Loading-Mode", value: "credentialed-prerender" }],
      },
    ];
  },
};
export default config;

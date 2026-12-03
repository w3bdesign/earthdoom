/**
 * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation.
 * This is especially useful for Docker builds.
 */
!process.env.SKIP_ENV_VALIDATION && (await import("./src/env.mjs"));

/** @type {import("next").NextConfig} */
const config = {
  reactStrictMode: true,
  // Lets the blog (www.earthdoom.com, same site but another origin) prerender the
  // login page before a visitor clicks "Play now"; Chrome drops such a prerender
  // unless the page opts in. See speculationRules in blog/…/BaseHead.astro.
  async headers() {
    return [
      {
        source: "/login/:path*",
        headers: [{ key: "Supports-Loading-Mode", value: "credentialed-prerender" }],
      },
    ];
  },
};
export default config;

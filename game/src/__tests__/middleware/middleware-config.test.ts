/**
 * Middleware Configuration Validation Tests
 * 
 * These tests validate the actual middleware configuration to prevent
 * Clerk from intercepting tRPC API calls and returning HTML instead of JSON.
 * 
 * BUG PREVENTED: Without proper configuration, Clerk middleware intercepts
 * /api/trpc/* routes and returns HTML redirects, causing:
 * "JSON.parse: unexpected character at line 1 column 1 of the JSON data"
 * 
 * SOLUTION: Mark /api/trpc/* as public routes in proxy.ts, allowing
 * tRPC to handle its own authentication via privateProcedure.
 */

import * as fs from "fs";
import * as path from "path";

describe("Middleware Configuration - Validation Tests", () => {
  let middlewareContent: string;

  beforeAll(() => {
    // Read the actual proxy.ts file (Next 16 name for middleware)
    const middlewarePath = path.join(__dirname, "../../proxy.ts");
    middlewareContent = fs.readFileSync(middlewarePath, "utf-8");
  });

  describe("Critical Configuration", () => {
    it("should mark /api/trpc/* routes as public to prevent HTML responses", () => {
      // This test will FAIL if the middleware doesn't include the tRPC route
      // and will PASS once we add it
      const hasTrpcPublicRoute = middlewareContent.includes('"/api/trpc/(.*)"');
      
      expect(hasTrpcPublicRoute).toBe(true);
    });

    it("keeps the embedded sign-in and sign-up pages public", () => {
      // Otherwise signed-out visitors are bounced away and never see <SignIn>/<SignUp>
      expect(middlewareContent).toContain('"/login(.*)"');
      expect(middlewareContent).toContain('"/register(.*)"');
    });

    it("should NOT use only placeholder routes", () => {
      // This ensures we're not just using the default placeholder
      const hasTrpcRoute = middlewareContent.includes('"/api/trpc/(.*)"');
      
      expect(hasTrpcRoute).toBe(true);
    });
  });

  describe("Matcher", () => {
    jest.mock("@clerk/nextjs/server", () => ({
      clerkMiddleware: () => () => undefined,
      createRouteMatcher: () => () => false,
    }));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { config } = require("../../proxy") as { config: { matcher: string[] } };
    const runsProxy = (pathname: string) =>
      config.matcher.some((m) => new RegExp(`^${m}$`).test(pathname));

    it.each(["/", "/mail", "/military", "/login", "/api/trpc/paUsers.getAll"])(
      "runs for %s",
      (pathname) => expect(runsProxy(pathname)).toBe(true),
    );

    it.each([
      // Turbopack dev chunks are named after packages; these used to be redirected
      "/_next/static/chunks/node_modules_%40trpc_client_dist_1c53kpch560-s._.js",
      "/_next/static/chunks/2t8d-lz347ni7.css",
      "/favicon.ico",
      "/site.webmanifest",
      "/apple-touch-icon.png",
    ])("skips static file %s", (pathname) => expect(runsProxy(pathname)).toBe(false));
  });
});

import { clerkMiddleware, createRouteMatcher } from "@clerk/nextjs/server";

// Define public routes that can be accessed without authentication
const isPublicRoute = createRouteMatcher([
  "/api/trpc/(.*)", // tRPC handles its own auth
  "/login(.*)", // Earth Doom's sign-in form
  "/register(.*)", // embedded <SignUp>
]);

// Define ignored routes that have no authentication information
const isIgnoredRoute = createRouteMatcher(["/no-auth-in-this-route"]);

export default clerkMiddleware(async (auth, request) => {
  // If the route is not public and not ignored, protect it
  if (!isPublicRoute(request) && !isIgnoredRoute(request)) {
    await auth.protect();
  }
});

export const config = {
  matcher: [
    // Every page, but not Next internals or static files (Clerk's recommended
    // matcher). Don't match on "trpc" anywhere in the path: dev chunk names such
    // as node_modules_@trpc_client….js would then be redirected to /login.
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    // Always run for API routes
    "/(api|trpc)(.*)",
  ],
};

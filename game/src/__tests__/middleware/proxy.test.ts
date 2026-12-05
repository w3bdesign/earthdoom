type Handler = (
  auth: { protect: () => Promise<void> },
  request: Request,
) => Promise<void>;

const clerk = vi.hoisted(() => ({ handler: undefined as Handler | undefined }));

// A route matcher that treats each pattern as an anchored regex on the pathname
vi.mock("@clerk/nextjs/server", () => ({
  clerkMiddleware: (handler: Handler) => {
    clerk.handler = handler;
    return handler;
  },
  createRouteMatcher: (patterns: string[]) => (request: Request) =>
    patterns.some((pattern) =>
      new RegExp(`^${pattern}$`).test(new URL(request.url).pathname),
    ),
}));

import "@/proxy";

const run = async (pathname: string) => {
  const protect = vi.fn().mockResolvedValue(undefined);
  await clerk.handler!(
    { protect },
    new Request(`https://game.test${pathname}`),
  );
  return protect;
};

describe("proxy", () => {
  it.each(["/", "/mail", "/military"])(
    "protects game page %s",
    async (path) => {
      expect(await run(path)).toHaveBeenCalledTimes(1);
    },
  );

  it.each([
    "/api/trpc/paUsers.getAll",
    "/login",
    "/login/factor-one",
    "/register",
    "/no-auth-in-this-route",
  ])("leaves %s public", async (path) => {
    expect(await run(path)).not.toHaveBeenCalled();
  });
});

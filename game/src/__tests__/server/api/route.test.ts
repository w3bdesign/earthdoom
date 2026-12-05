type HandlerOpts = {
  endpoint: string;
  req: Request;
  createContext: () => unknown;
  onError: (opts: {
    path?: string;
    error: { code: string; message: string };
  }) => void;
};

const mocks = vi.hoisted(() => ({
  env: { NODE_ENV: "production" },
  fetchRequestHandler: vi.fn(),
  createTRPCContext: vi.fn(),
}));

vi.mock("@trpc/server/adapters/fetch", () => ({
  fetchRequestHandler: mocks.fetchRequestHandler,
}));
vi.mock("@/env.mjs", () => ({
  get env() {
    return mocks.env;
  },
}));
vi.mock("@/server/api/trpc", () => ({
  createTRPCContext: mocks.createTRPCContext,
}));
vi.mock("@/server/api/root", () => ({ appRouter: { tag: "appRouter" } }));

import { GET, POST } from "@/app/api/trpc/[trpc]/route";

const URL_ = "https://game.test/api/trpc/paUsers.getAll";

/** The options the route handed to tRPC's fetch adapter for `req`. */
const handle = (req: Request) => {
  void GET(req);
  return mocks.fetchRequestHandler.mock.calls.at(-1)![0] as HandlerOpts;
};

beforeEach(() => {
  mocks.env.NODE_ENV = "production";
  mocks.fetchRequestHandler.mockReset().mockReturnValue("trpc response");
  mocks.createTRPCContext.mockReset();
});

describe("tRPC route handler", () => {
  it("exports the same handler for GET and POST", () => {
    expect(POST).toBe(GET);
  });

  it("blocks cross-origin writes with a JSON 403", async () => {
    const res = (await POST(
      new Request(URL_, {
        method: "POST",
        headers: { origin: "https://evil.test" },
      }),
    )) as Response;

    expect(res.status).toBe(403);
    expect(res.headers.get("content-type")).toBe("application/json");
    await expect(res.json()).resolves.toEqual({
      error: { message: "Cross-origin request blocked" },
    });
    expect(mocks.fetchRequestHandler).not.toHaveBeenCalled();
  });

  it("passes same-origin requests to tRPC with a context from their headers", () => {
    const req = new Request(URL_);
    expect(GET(req)).toBe("trpc response");

    const opts = handle(req);
    expect(opts).toMatchObject({
      endpoint: "/api/trpc",
      req,
      router: { tag: "appRouter" },
    });
    opts.createContext();
    expect(mocks.createTRPCContext).toHaveBeenCalledWith({
      headers: req.headers,
    });
  });

  describe("onError", () => {
    const boom = { code: "INTERNAL_SERVER_ERROR", message: "db down" };
    let error: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    });

    it("logs every error with its message in development", () => {
      mocks.env.NODE_ENV = "development";
      const { onError } = handle(new Request(URL_));

      onError({
        path: "paUsers.getAll",
        error: { code: "FORBIDDEN", message: "no" },
      });
      onError({ error: boom });

      expect(error).toHaveBeenNthCalledWith(
        1,
        "❌ tRPC failed on %s: %s",
        "paUsers.getAll",
        "no",
      );
      expect(error).toHaveBeenNthCalledWith(
        2,
        "❌ tRPC failed on %s: %s",
        "<no-path>",
        "db down",
      );
    });

    it("logs only unexpected errors, with details, in production", () => {
      const { onError } = handle(new Request(URL_));

      onError({ path: "x", error: { code: "FORBIDDEN", message: "no" } });
      expect(error).not.toHaveBeenCalled();

      onError({ path: "paUsers.getAll", error: boom });
      onError({ error: boom });
      expect(error).toHaveBeenNthCalledWith(
        1,
        "tRPC failed on %s:",
        "paUsers.getAll",
        boom,
      );
      expect(error).toHaveBeenNthCalledWith(
        2,
        "tRPC failed on %s:",
        "<no-path>",
        boom,
      );
    });
  });
});

import React from "react";

import LoginPage from "@/app/(auth)/login/[[...index]]/page";

class RedirectError extends Error {
  constructor(public url: string) {
    super(`NEXT_REDIRECT ${url}`);
  }
}

const mockRedirect = vi.fn((url: string) => {
  throw new RedirectError(url);
});
vi.mock("next/navigation", () => ({
  redirect: (url: string) => mockRedirect(url),
}));

const mockHeaders = vi.fn();
vi.mock("next/headers", () => ({
  headers: () => mockHeaders(),
}));

const mockGetViewer = vi.fn();
const mockGetPlayerByNick = vi.fn();
vi.mock("@/trpc/server", () => ({
  getViewer: () => mockGetViewer(),
  trpc: {
    paUsers: {
      getPlayerByNick: (...args: unknown[]) => mockGetPlayerByNick(...args),
    },
  },
}));

vi.mock("@/app/(auth)/login/[[...index]]/SignInPanel", () => ({
  __esModule: true,
  default: () => <div data-testid="sign-in-panel" />,
}));

const ORIGIN_HEADERS = new Headers({
  host: "game.earthdoom.com",
  "x-forwarded-proto": "https",
});

const renderPage = (params: Record<string, string | string[]> = {}) =>
  LoginPage({ searchParams: Promise.resolve(params) });

const expectRedirect = async (promise: Promise<unknown>, url: string) => {
  await expect(promise).rejects.toBeInstanceOf(RedirectError);
  expect(mockRedirect).toHaveBeenCalledWith(url);
};

describe("Login server page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockHeaders.mockResolvedValue(ORIGIN_HEADERS);
  });

  it("renders the sign-in panel for signed-out visitors without looking anything up", async () => {
    mockGetViewer.mockResolvedValue(null);
    const element = await renderPage();
    expect(React.isValidElement(element)).toBe(true);
    expect(mockGetPlayerByNick).not.toHaveBeenCalled();
    expect(mockRedirect).not.toHaveBeenCalled();
  });

  it("redirects a signed-in user without a player to addUser", async () => {
    mockGetViewer.mockResolvedValue({ nick: "new" });
    mockGetPlayerByNick.mockResolvedValue(null);
    await expectRedirect(renderPage(), "/addUser");
    expect(mockGetPlayerByNick).toHaveBeenCalledWith({ nick: "new" });
  });

  it("redirects a signed-in player to the overview by default", async () => {
    mockGetViewer.mockResolvedValue({ nick: "admin" });
    mockGetPlayerByNick.mockResolvedValue({ id: 1 });
    await expectRedirect(renderPage(), "/");
  });

  it("redirects a signed-in player back to a same-origin redirect_url", async () => {
    mockGetViewer.mockResolvedValue({ nick: "admin" });
    mockGetPlayerByNick.mockResolvedValue({ id: 1 });
    await expectRedirect(
      renderPage({ redirect_url: "https://game.earthdoom.com/mail?nick=Bob" }),
      "/mail?nick=Bob",
    );
  });

  it("uses the first redirect_url when several are given", async () => {
    mockGetViewer.mockResolvedValue({ nick: "admin" });
    mockGetPlayerByNick.mockResolvedValue({ id: 1 });
    await expectRedirect(
      renderPage({ redirect_url: ["/ranking", "/mail"] }),
      "/ranking",
    );
  });

  it("ignores an external redirect_url", async () => {
    mockGetViewer.mockResolvedValue({ nick: "admin" });
    mockGetPlayerByNick.mockResolvedValue({ id: 1 });
    await expectRedirect(
      renderPage({ redirect_url: "https://evil.example/" }),
      "/",
    );
  });

  it("prefers x-forwarded-host when checking the origin", async () => {
    mockHeaders.mockResolvedValue(
      new Headers({
        host: "internal:3000",
        "x-forwarded-host": "game.earthdoom.com",
      }),
    );
    mockGetViewer.mockResolvedValue({ nick: "admin" });
    mockGetPlayerByNick.mockResolvedValue({ id: 1 });
    await expectRedirect(
      renderPage({ redirect_url: "https://game.earthdoom.com/news" }),
      "/news",
    );
  });

  it("falls back to the client panel if the player lookup fails", async () => {
    mockGetViewer.mockResolvedValue({ nick: "admin" });
    mockGetPlayerByNick.mockRejectedValue(new Error("db down"));
    const element = await renderPage();
    expect(React.isValidElement(element)).toBe(true);
    expect(mockRedirect).not.toHaveBeenCalled();
  });
  it("builds an empty host when no host header is sent", async () => {
    mockHeaders.mockResolvedValue(new Headers({}));
    mockGetViewer.mockResolvedValue({ nick: "admin" });
    mockGetPlayerByNick.mockResolvedValue({ id: 1 });
    // The origin is just "https://", so an absolute redirect_url is not same-origin
    await expectRedirect(
      renderPage({ redirect_url: "https://game.earthdoom.com/news" }),
      "/",
    );
  });
});

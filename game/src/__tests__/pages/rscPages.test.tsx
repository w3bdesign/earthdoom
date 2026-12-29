import { render, screen } from "@testing-library/react";
import { type ReactElement, type ReactNode } from "react";

const mocks = vi.hoisted(() => {
  const prefetch = () => vi.fn().mockResolvedValue(undefined);
  return {
    getViewer: vi.fn(),
    getQueryData: vi.fn(),
    trpc: {
      paTag: { getAll: { prefetch: prefetch() } },
      paUsers: {
        getAll: { prefetch: prefetch() },
        getContinentIncoming: { prefetch: prefetch() },
        getPlayerByNick: { prefetch: prefetch() },
        getHostiles: { prefetch: prefetch() },
        getFriendlies: { prefetch: prefetch() },
        getAttackedPlayer: { prefetch: prefetch() },
        getDefendedPlayer: { prefetch: prefetch() },
      },
      paNews: { getAllNewsByUserId: { prefetch: prefetch() } },
      paMail: {
        getAllMailByNick: { prefetch: prefetch() },
        getSentMailByNick: { prefetch: prefetch() },
        getUnseenMailByUserId: { prefetch: prefetch() },
      },
    },
  };
});

vi.mock("@/trpc/server", () => ({
  getViewer: mocks.getViewer,
  trpc: mocks.trpc,
  shellTrpc: mocks.trpc,
  getShellQueryClient: () => ({ getQueryData: mocks.getQueryData }),
  HydrateClient: ({ children }: { children: ReactNode }) => (
    <div data-testid="hydrate">{children}</div>
  ),
  HydrateShell: ({ children }: { children: ReactNode }) => (
    <div data-testid="hydrate-shell">{children}</div>
  ),
}));

vi.mock("@clerk/nextjs", () => ({
  Show: ({
    children,
    fallback,
  }: {
    children: ReactNode;
    fallback: ReactNode;
  }) => (
    <div data-testid="show">
      {children}
      <div data-testid="fallback">{fallback}</div>
    </div>
  ),
  RedirectToSignIn: () => <span>redirect-to-sign-in</span>,
}));

vi.mock("react-hot-toast", () => ({ Toaster: () => <span>toaster</span> }));

vi.mock("@/app/(game)/alliance/_components/AllianceView", () => ({
  default: () => <span>AllianceView</span>,
}));
vi.mock("@/app/(game)/contnews/_components/ContNewsView", () => ({
  default: () => <span>ContNewsView</span>,
}));
vi.mock("@/app/(game)/country/_components/CountryView", () => ({
  default: () => <span>CountryView</span>,
}));
vi.mock("@/app/(game)/news/_components/NewsView", () => ({
  default: () => <span>NewsView</span>,
}));
vi.mock("@/app/(game)/ranking/_components/RankingView", () => ({
  default: () => <span>RankingView</span>,
}));
vi.mock("@/app/(game)/mail/_components/MailView", () => ({
  default: ({ recipientNick }: { recipientNick?: string }) => (
    <span>MailView:{recipientNick ?? "none"}</span>
  ),
}));
vi.mock("@/app/(game)/military/_components/MilitaryView", () => ({
  default: (p: { initialTarget: string; initialMode: string }) => (
    <span>
      MilitaryView:{p.initialTarget}:{p.initialMode}
    </span>
  ),
}));
vi.mock("@/app/(game)/spying/_components/SpyingView", () => ({
  default: ({ initialTarget }: { initialTarget: string }) => (
    <span>SpyingView:{initialTarget}</span>
  ),
}));

import AlliancePage from "@/app/(game)/alliance/page";
import ContnewsPage from "@/app/(game)/contnews/page";
import CountryPage from "@/app/(game)/country/page";
import NewsPage from "@/app/(game)/news/page";
import RankingPage from "@/app/(game)/ranking/page";
import MailPage from "@/app/(game)/mail/page";
import MilitaryPage from "@/app/(game)/military/page";
import SpyingPage from "@/app/(game)/spying/page";
import GameLayout from "@/app/(game)/layout";
import GameGate from "@/app/(game)/GameGate";

const renderAsync = async (el: Promise<ReactElement>) => render(await el);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("viewer-prefetching RSC pages", () => {
  const cases = [
    [
      "alliance",
      AlliancePage,
      "AllianceView",
      () => mocks.trpc.paTag.getAll.prefetch,
      undefined,
    ],
    [
      "contnews",
      ContnewsPage,
      "ContNewsView",
      () => mocks.trpc.paUsers.getContinentIncoming.prefetch,
      { nick: "admin" },
    ],
    [
      "country",
      CountryPage,
      "CountryView",
      () => mocks.trpc.paUsers.getAll.prefetch,
      undefined,
    ],
    [
      "news",
      NewsPage,
      "NewsView",
      () => mocks.trpc.paNews.getAllNewsByUserId.prefetch,
      { nick: "admin" },
    ],
    [
      "ranking",
      RankingPage,
      "RankingView",
      () => mocks.trpc.paUsers.getAll.prefetch,
      undefined,
    ],
  ] as const;

  it.each(cases)(
    "%s prefetches for a viewer",
    async (_n, Page, text, fn, arg) => {
      mocks.getViewer.mockResolvedValue({ nick: "admin" });
      await renderAsync(Page());
      expect(screen.getByTestId("hydrate")).toHaveTextContent(text);
      if (arg) expect(fn()).toHaveBeenCalledWith(arg);
      else expect(fn()).toHaveBeenCalled();
    },
  );

  it.each(cases)(
    "%s waits for its data before rendering",
    async (_n, Page, _text, fn) => {
      mocks.getViewer.mockResolvedValue({ nick: "admin" });
      let finish = () => {};
      fn().mockReturnValueOnce(new Promise<void>((r) => (finish = r)));
      const rendered = vi.fn();
      const page = Page().then(rendered);
      await new Promise((r) => setTimeout(r));
      expect(rendered).not.toHaveBeenCalled();
      finish();
      await page;
      expect(rendered).toHaveBeenCalled();
    },
  );

  it.each(cases)(
    "%s skips prefetch without a viewer",
    async (_n, Page, text, fn) => {
      mocks.getViewer.mockResolvedValue(null);
      await renderAsync(Page());
      expect(screen.getByText(text)).toBeInTheDocument();
      expect(fn()).not.toHaveBeenCalled();
    },
  );
});

describe("MailPage", () => {
  it("prefetches mail and passes a string nick", async () => {
    mocks.getViewer.mockResolvedValue({ nick: "admin" });
    await renderAsync(
      MailPage({ searchParams: Promise.resolve({ nick: "bob" }) }),
    );
    expect(screen.getByText("MailView:bob")).toBeInTheDocument();
    expect(mocks.trpc.paMail.getAllMailByNick.prefetch).toHaveBeenCalledWith({
      nick: "admin",
    });
    expect(mocks.trpc.paMail.getSentMailByNick.prefetch).toHaveBeenCalledWith({
      nick: "admin",
    });
  });

  it("ignores array nicks and skips prefetch without a viewer", async () => {
    mocks.getViewer.mockResolvedValue(null);
    await renderAsync(
      MailPage({ searchParams: Promise.resolve({ nick: ["a", "b"] }) }),
    );
    expect(screen.getByText("MailView:none")).toBeInTheDocument();
    expect(mocks.trpc.paMail.getAllMailByNick.prefetch).not.toHaveBeenCalled();
  });
});

describe("MilitaryPage", () => {
  it("pre-fills target and defend mode", async () => {
    await renderAsync(
      MilitaryPage({
        searchParams: Promise.resolve({ target: "bob", action: "defend" }),
      }),
    );
    expect(screen.getByText("MilitaryView:bob:defend")).toBeInTheDocument();
  });

  it("defaults to empty target and attack", async () => {
    await renderAsync(
      MilitaryPage({
        searchParams: Promise.resolve({ target: ["x"], action: "x" }),
      }),
    );
    expect(screen.getByText("MilitaryView::attack")).toBeInTheDocument();
  });
});

describe("SpyingPage", () => {
  it("pre-fills a string target", async () => {
    await renderAsync(
      SpyingPage({ searchParams: Promise.resolve({ target: "bob" }) }),
    );
    expect(screen.getByText("SpyingView:bob")).toBeInTheDocument();
  });

  it("ignores a non-string target", async () => {
    await renderAsync(SpyingPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText("SpyingView:")).toBeInTheDocument();
  });
});

describe("GameLayout", () => {
  const children = <span>child</span>;

  it("renders without prefetching when signed out", async () => {
    mocks.getViewer.mockResolvedValue(null);
    await renderAsync(GameLayout({ children }));
    expect(screen.getByTestId("hydrate-shell")).toHaveTextContent("child");
    expect(mocks.trpc.paUsers.getPlayerByNick.prefetch).not.toHaveBeenCalled();
  });

  it("prefetches the shell but not fleet status without a player", async () => {
    mocks.getViewer.mockResolvedValue({ nick: "admin" });
    mocks.getQueryData.mockReturnValue(undefined);
    await renderAsync(GameLayout({ children }));
    expect(mocks.trpc.paUsers.getPlayerByNick.prefetch).toHaveBeenCalledWith({
      nick: "admin",
    });
    expect(mocks.trpc.paMail.getUnseenMailByUserId.prefetch).toHaveBeenCalled();
    expect(mocks.trpc.paUsers.getHostiles.prefetch).toHaveBeenCalled();
    expect(mocks.trpc.paUsers.getFriendlies.prefetch).toHaveBeenCalled();
    expect(
      mocks.trpc.paUsers.getAttackedPlayer.prefetch,
    ).not.toHaveBeenCalled();
  });

  it("prefetches fleet status for the player's targets", async () => {
    mocks.getViewer.mockResolvedValue({ nick: "admin" });
    mocks.getQueryData.mockReturnValue({ war: 4, def: 7 });
    await renderAsync(GameLayout({ children }));
    expect(mocks.trpc.paUsers.getAttackedPlayer.prefetch).toHaveBeenCalledWith({
      Warid: 4,
    });
    expect(mocks.trpc.paUsers.getDefendedPlayer.prefetch).toHaveBeenCalledWith({
      Defid: 7,
    });
  });
});

describe("GameGate", () => {
  it("renders the toaster, children and the sign-in fallback", () => {
    render(
      <GameGate>
        <span>inner</span>
      </GameGate>,
    );
    expect(screen.getByText("toaster")).toBeInTheDocument();
    expect(screen.getByText("inner")).toBeInTheDocument();
    expect(screen.getByTestId("fallback")).toHaveTextContent(
      "redirect-to-sign-in",
    );
  });
});

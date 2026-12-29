import type React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import News from "@/app/(game)/news/_components/NewsView";
import { createMockPaPlayer } from "../../test-utils/players";
import { ToastComponent } from "../../components/ui";

const mockUseUser = vi.fn();

vi.mock("@clerk/nextjs", () => ({
  useUser: () => mockUseUser(),
}));

let capturedOnSuccess: (() => Promise<void>) | undefined;
let capturedOnError:
  | ((
      error?: unknown,
      variables?: unknown,
      context?: { rollback: () => void },
    ) => void)
  | undefined;
let capturedOnMutate:
  | ((variables: { nick: string }) => Promise<{ rollback: () => void }>)
  | undefined;
let capturedOnSettled: (() => Promise<void>) | undefined;
const mockCancel = vi.fn().mockResolvedValue(undefined);
const mockGetData = vi.fn();
const mockSetData = vi.fn();
const mockDeleteAllNews = vi.fn();
const mockInvalidate = vi.fn().mockResolvedValue(undefined);
const mockRefetch = vi.fn().mockResolvedValue(undefined);
const mockGetAllNewsByUserId = vi.fn();
const mockGetPlayerByNick = vi.fn();

vi.mock("../../utils/api", () => ({
  api: {
    useUtils: () => ({
      paNews: {
        getAllNewsByUserId: {
          invalidate: mockInvalidate,
          refetch: mockRefetch,
          cancel: mockCancel,
          getData: mockGetData,
          setData: mockSetData,
        },
      },
    }),
    paNews: {
      getAllNewsByUserId: {
        useQuery: () => mockGetAllNewsByUserId(),
      },
      deleteAllNews: {
        useMutation: (opts: {
          onSuccess?: () => Promise<void>;
          onError?: typeof capturedOnError;
          onMutate?: typeof capturedOnMutate;
          onSettled?: typeof capturedOnSettled;
        }) => {
          capturedOnSuccess = opts.onSuccess;
          capturedOnError = opts.onError;
          capturedOnMutate = opts.onMutate;
          capturedOnSettled = opts.onSettled;
          return { mutate: mockDeleteAllNews, isLoading: false };
        },
      },
    },
    paUsers: {
      getPlayerByNick: {
        useQuery: () => mockGetPlayerByNick(),
      },
    },
  },
}));

vi.mock("../../components/common/Layout", () => ({
  Layout: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="layout">{children}</div>
  ),
}));

vi.mock("../../components/common/Loader/LoadingSpinner", () => ({
  __esModule: true,
  default: () => <div data-testid="loading-spinner">Loading...</div>,
}));

vi.mock("../../components/ui", () => ({
  Button: ({
    children,
    onClick,
    disabled,
  }: {
    children: React.ReactNode;
    onClick?: () => void;
    disabled?: boolean;
  }) => (
    <button onClick={onClick} disabled={disabled}>
      {children}
    </button>
  ),
  ToastComponent: vi.fn(),
}));

vi.mock("../../components/features/News/NewsTable", () => ({
  __esModule: true,
  default: () => <div data-testid="news-table">News Table</div>,
}));

vi.mock("../../components/features/News", () => ({
  CombatReport: ({ title }: { title: string }) => (
    <div data-testid="combat-report">{title}</div>
  ),
}));

vi.mock("../../utils/functions", () => ({
  isJSON: (str: string) => {
    try {
      const val = JSON.parse(str);
      return typeof val === "object" && val !== null;
    } catch {
      return false;
    }
  },
}));

/** Set up mocks for an authenticated user with news data */
function setupWithNews(newsData: unknown) {
  mockUseUser.mockReturnValue({
    user: { username: "TestUser" },
    isSignedIn: true,
  });
  mockGetAllNewsByUserId.mockReturnValue({ data: newsData, isLoading: false });
  mockGetPlayerByNick.mockReturnValue({ data: createMockPaPlayer() });
}

/** Set up mocks for an unauthenticated/loading scenario */
function setupUnauthenticated(
  user: unknown,
  newsReturn: { data: unknown; isLoading: boolean },
) {
  mockUseUser.mockReturnValue(user);
  mockGetAllNewsByUserId.mockReturnValue(newsReturn);
  mockGetPlayerByNick.mockReturnValue({ data: null });
}

describe("News page", () => {
  beforeEach(() => vi.clearAllMocks());

  it("returns null when not signed in", () => {
    setupUnauthenticated(
      { user: null, isSignedIn: false },
      { data: null, isLoading: false },
    );
    const { container } = render(<News />);
    expect(container.innerHTML).toBe("");
  });

  it("returns null when signed in but no username", () => {
    setupUnauthenticated(
      { user: { username: null }, isSignedIn: true },
      { data: null, isLoading: false },
    );
    const { container } = render(<News />);
    expect(container.innerHTML).toBe("");
  });

  it("renders loading spinner when data not available", () => {
    setupUnauthenticated(
      { user: { username: "TestUser" }, isSignedIn: true },
      { data: null, isLoading: true },
    );
    render(<News />);
    expect(screen.getByText("Loading...")).toBeInTheDocument();
  });

  it('renders "No news to report" when news array is empty', () => {
    setupWithNews({ news: [] });
    render(<News />);
    expect(screen.getByText("No news to report")).toBeInTheDocument();
  });

  it("renders news table when news exist", () => {
    setupWithNews({
      news: [{ id: 1, news: "Test news", time: 1000000, userId: 1, seen: 0 }],
    });
    render(<News />);
    expect(screen.getByTestId("news-table")).toBeInTheDocument();
  });

  it("renders Delete All button when news exist", () => {
    setupWithNews({
      news: [{ id: 1, news: "Test news", time: 1000000, userId: 1, seen: 0 }],
    });
    render(<News />);
    expect(
      screen.getByRole("button", { name: "Delete all" }),
    ).toBeInTheDocument();
  });

  it("deletes all news only after confirming", () => {
    setupWithNews({
      news: [{ id: 1, news: "Test news", time: 1000000, userId: 1, seen: 0 }],
    });
    render(<News />);
    fireEvent.click(screen.getByRole("button", { name: "Delete all" }));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(mockDeleteAllNews).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Delete all" }));
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(mockDeleteAllNews).toHaveBeenCalledWith({ nick: "TestUser" });
  });

  it("calls ToastComponent with success on mutation success", async () => {
    setupWithNews({
      news: [{ id: 1, news: "Test news", time: 1000000, userId: 1, seen: 0 }],
    });
    render(<News />);

    await act(async () => {
      await capturedOnSuccess?.();
    });

    expect(ToastComponent).toHaveBeenCalledWith({
      message: "News deleted",
      type: "success",
    });
  });

  it("calls ToastComponent with error on mutation error", () => {
    setupWithNews({
      news: [{ id: 1, news: "Test news", time: 1000000, userId: 1, seen: 0 }],
    });
    render(<News />);
    capturedOnError?.();

    expect(ToastComponent).toHaveBeenCalledWith({
      message: "Database error",
      type: "error",
    });
  });

  it("renders combat reports for valid JSON combat news", () => {
    const combatReport = JSON.stringify({
      title: "Combat report",
      defenders: { infantry: { total: 10, lost: "3" } },
      attackers: { ships: { total: 5, lost: "2" } },
      yours: { result: "win" },
      land: { gained: 3 },
    });

    setupWithNews({
      news: [{ id: 1, news: combatReport, time: 1000000, userId: 1, seen: 0 }],
    });
    render(<News />);
    expect(screen.getByTestId("combat-report")).toBeInTheDocument();
  });

  it("empties the list optimistically and restores it when the delete fails", async () => {
    const previous = {
      news: [{ id: 1, news: "Test news", time: 1000000, userId: 1, seen: 0 }],
    };
    setupWithNews(previous);
    mockGetData.mockReturnValue(previous);
    render(<News />);

    let context: { rollback: () => void } | undefined;
    await act(async () => {
      context = await capturedOnMutate?.({ nick: "TestUser" });
    });
    expect(mockCancel).toHaveBeenCalledWith({ nick: "TestUser" });
    expect(mockSetData).toHaveBeenLastCalledWith(
      { nick: "TestUser" },
      expect.any(Function),
    );
    const updater = mockSetData.mock.calls.at(-1)?.[1] as (
      old: unknown,
    ) => unknown;
    expect(updater(previous)).toEqual({ news: [] });

    act(() =>
      capturedOnError?.(new Error("db"), { nick: "TestUser" }, context),
    );
    const restore = mockSetData.mock.calls.at(-1)?.[1] as (
      old: unknown,
    ) => unknown;
    expect(mockSetData).toHaveBeenCalledTimes(2);
    expect(restore({ news: [] })).toBe(previous);
  });

  it("refreshes the news list once the delete settles", async () => {
    setupWithNews({ news: [] });
    render(<News />);
    await act(async () => {
      await capturedOnSettled?.();
    });
    expect(mockInvalidate).toHaveBeenCalledTimes(1);
  });

  it("skips JSON news that is not a combat report", () => {
    setupWithNews({
      news: [
        {
          id: 1,
          news: JSON.stringify({ title: "Something else" }),
          time: 1000000,
          userId: 1,
          seen: 0,
        },
      ],
    });
    render(<News />);
    expect(screen.queryByText("Combat report")).not.toBeInTheDocument();
  });
  it("shows a spinner in the panel while news is refetching", () => {
    setupWithNews({ news: [] });
    mockGetAllNewsByUserId.mockReturnValue({
      data: { news: [] },
      isLoading: true,
    });
    render(<News />);
    expect(screen.getByText("Loading...")).toBeInTheDocument();
  });
});

import React from "react";
import { render, screen, act, fireEvent } from "@testing-library/react";
import Mail from "@/app/(game)/mail/_components/MailView";

const mockUsePlayerData = jest.fn();
jest.mock("../../utils/usePlayerData", () => ({
  usePlayerData: () => mockUsePlayerData(),
}));

type Rollback = { rollback: () => void } | undefined;
let capturedMarkSeenOnSuccess: (() => Promise<void> | void) | undefined;
let capturedMarkSeenOnError:
  | ((error?: unknown, variables?: unknown, context?: Rollback) => void)
  | undefined;
let capturedMarkSeenOnMutate: (() => Promise<Rollback>) | undefined;
let capturedMarkSeenOnSettled: (() => Promise<void>) | undefined;
const mockMarkAsSeen = jest.fn();
const mockGetAllMail = jest.fn();
const mockGetSentMail = jest.fn();
const mockInvalidate = jest.fn().mockResolvedValue(undefined);
const mockInvalidateUnseen = jest.fn().mockResolvedValue(undefined);
const mockRefetch = jest.fn().mockResolvedValue(undefined);

/** Minimal in-memory stand-in for the tRPC cache helpers used optimistically */
const mockCache = new Map<string, unknown>();
const mockCachedProc = (name: string) => ({
  cancel: jest.fn().mockResolvedValue(undefined),
  getData: () => mockCache.get(name),
  setData: (_input: unknown, updater: (old: unknown) => unknown) => {
    mockCache.set(name, updater(mockCache.get(name)));
  },
});

jest.mock("../../utils/api", () => ({
  api: {
    useUtils: () => ({
      paMail: {
        getAllMailByNick: {
          ...mockCachedProc("all"),
          invalidate: mockInvalidate,
          refetch: mockRefetch,
        },
        getUnseenMailByUserId: {
          ...mockCachedProc("unseen"),
          invalidate: mockInvalidateUnseen,
        },
      },
    }),
    paMail: {
      getAllMailByNick: { useQuery: () => mockGetAllMail() },
      getSentMailByNick: { useQuery: () => mockGetSentMail() },
      markAsSeen: {
        useMutation: (opts: {
          onMutate?: () => Promise<Rollback>;
          onSuccess?: () => Promise<void> | void;
          onError?: (e?: unknown, v?: unknown, c?: Rollback) => void;
          onSettled?: () => Promise<void>;
        }) => {
          capturedMarkSeenOnMutate = opts.onMutate;
          capturedMarkSeenOnSuccess = opts.onSuccess;
          capturedMarkSeenOnError = opts.onError;
          capturedMarkSeenOnSettled = opts.onSettled;
          return { mutate: mockMarkAsSeen, isLoading: false };
        },
      },
    },
  },
}));

jest.mock("../../components/common/Layout", () => ({
  Layout: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="layout">{children}</div>
  ),
}));

jest.mock("../../components/common/Loader/LoadingSpinner", () => ({
  __esModule: true,
  default: () => <div data-testid="loading-spinner">Loading...</div>,
}));

jest.mock("../../components/features/Mail/MailTable", () => ({
  __esModule: true,
  default: () => <div data-testid="mail-table">Mail Table</div>,
}));

jest.mock("../../components/features/Mail/SentMailTable", () => ({
  __esModule: true,
  default: () => <div data-testid="sent-mail-table">Sent Mail Table</div>,
}));

jest.mock("../../components/features/Mail/NewMail", () => ({
  __esModule: true,
  default: () => <div data-testid="new-mail">New Mail</div>,
}));

jest.mock("../../components/ui", () => ({
  Button: ({
    children,
    onClick,
  }: {
    children: React.ReactNode;
    onClick?: () => void;
    extraClasses?: string;
  }) => (
    <button data-testid="button" onClick={onClick}>
      {children}
    </button>
  ),
  ToastComponent: jest.fn(),
}));

const createPlayer = (overrides = {}) => ({
  id: 1,
  nick: "Test",
  crystal: 5000,
  metal: 3000,
  energy: 1000,
  r_energy: 0,
  ui_roids: 3,
  score: 100,
  size: 10,
  rank: 1,
  tag: "",
  c_airport: 0,
  c_crystal: 0,
  c_metal: 0,
  c_abase: 0,
  c_wstation: 0,
  c_amp1: 0,
  c_amp2: 0,
  c_warfactory: 0,
  c_destfact: 0,
  c_scorpfact: 0,
  c_energy: 0,
  c_odg: 0,
  r_imcrystal: 0,
  r_immetal: 0,
  ...overrides,
});

/** Set up mocks for an authenticated user with mail data */
function setupWithMail(mailData: unknown, sentData: unknown = { mail: [] }) {
  mockUsePlayerData.mockReturnValue({
    paPlayer: createPlayer(),
    isAuthenticated: true,
    user: { username: "Test" },
  });
  mockGetAllMail.mockReturnValue({ data: mailData, isLoading: false });
  mockGetSentMail.mockReturnValue({ data: sentData, isLoading: false });
}

describe("Mail page", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockGetAllMail.mockReturnValue({ data: null, isLoading: false });
    mockGetSentMail.mockReturnValue({ data: null, isLoading: false });
  });

  it("renders the Sent panel with its count below the inbox", () => {
    setupWithMail(
      { mail: [] },
      {
        mail: [
          {
            id: 7,
            seen: 0,
            news: "Hi",
            header: "Yo",
            sentTo: 2,
            sentFrom: 1,
            time: 0,
            toNick: "Rival",
          },
        ],
      },
    );
    render(<Mail />);
    const sent = screen.getByRole("heading", { name: /^Sent/ });
    expect(sent).toHaveTextContent("1");
    expect(screen.getByTestId("sent-mail-table")).toBeInTheDocument();
  });

  it("shows the skeleton until sent mail has loaded", () => {
    setupWithMail({ mail: [] });
    mockGetSentMail.mockReturnValue({ data: undefined, isLoading: true });
    render(<Mail />);
    expect(screen.queryByTestId("mail-table")).not.toBeInTheDocument();
    expect(screen.queryByTestId("sent-mail-table")).not.toBeInTheDocument();
  });

  it("shows the new-mail form when a ?nick= recipient is passed in", () => {
    setupWithMail({ mail: [] });
    render(<Mail recipientNick="Rival" />);
    expect(screen.getByText("New mail to Rival")).toBeInTheDocument();
    expect(screen.getByTestId("new-mail")).toBeInTheDocument();
  });

  it("hides the new-mail form without a ?nick= recipient", () => {
    setupWithMail({ mail: [] });
    render(<Mail />);
    expect(screen.queryByTestId("new-mail")).not.toBeInTheDocument();
  });

  it("renders null when user is not authenticated", () => {
    mockUsePlayerData.mockReturnValue({
      paPlayer: null,
      isAuthenticated: false,
      user: null,
    });
    const { container } = render(<Mail />);
    expect(container.innerHTML).toBe("");
  });

  it("renders loading spinner when mail or player data is not loaded", () => {
    mockUsePlayerData.mockReturnValue({
      paPlayer: null,
      isAuthenticated: true,
      user: { username: "Test" },
    });
    mockGetAllMail.mockReturnValue({ data: null, isLoading: true });
    render(<Mail />);
    expect(screen.getByText("Loading...")).toBeInTheDocument();
  });

  it("renders mail table when data is loaded", () => {
    setupWithMail({
      mail: [
        { id: 1, seen: 1, news: "Hello", header: "Test", sentTo: 1, time: 0 },
      ],
    });
    render(<Mail />);
    expect(screen.getByTestId("mail-table")).toBeInTheDocument();
  });

  it('renders the "Inbox" heading', () => {
    setupWithMail({ mail: [] });
    render(<Mail />);
    expect(screen.getByRole("heading", { name: /^Inbox/ })).toBeInTheDocument();
  });

  it('renders "Mark all as seen" button when there are unseen emails', () => {
    setupWithMail({
      mail: [
        { id: 1, seen: 0, news: "Hello", header: "Test", sentTo: 1, time: 0 },
      ],
    });
    render(<Mail />);
    expect(screen.getByText("Mark all as seen")).toBeInTheDocument();
  });

  it('does not render "Mark all as seen" button when all emails are seen', () => {
    setupWithMail({
      mail: [
        { id: 1, seen: 1, news: "Hello", header: "Test", sentTo: 1, time: 0 },
      ],
    });
    render(<Mail />);
    expect(screen.queryByText("Mark all as seen")).not.toBeInTheDocument();
  });

  it('calls markAsSeen when "Mark all as seen" button is clicked', () => {
    setupWithMail({
      mail: [
        { id: 1, seen: 0, news: "Hello", header: "Test", sentTo: 1, time: 0 },
      ],
    });
    render(<Mail />);
    fireEvent.click(screen.getByText("Mark all as seen"));
    expect(mockMarkAsSeen).toHaveBeenCalledWith({ sentTo: 1 });
  });

  it("invalidates inbox and unread badge once settled, without a redundant refetch", async () => {
    setupWithMail({ mail: [] });
    render(<Mail />);

    await act(async () => {
      await capturedMarkSeenOnSettled?.();
    });

    expect(mockInvalidate).toHaveBeenCalled();
    expect(mockInvalidateUnseen).toHaveBeenCalled();
    expect(mockRefetch).not.toHaveBeenCalled();
  });

  it("marks everything seen and clears the badge before the server answers", async () => {
    mockCache.set("all", {
      mail: [
        { id: 1, seen: 0 },
        { id: 2, seen: 0 },
      ],
    });
    mockCache.set("unseen", { email: [{ id: 1 }, { id: 2 }] });
    setupWithMail({ mail: [] });
    render(<Mail />);

    await act(async () => {
      await capturedMarkSeenOnMutate?.();
    });

    expect(mockCache.get("all")).toEqual({
      mail: [
        { id: 1, seen: 1 },
        { id: 2, seen: 1 },
      ],
    });
    expect(mockCache.get("unseen")).toEqual({ email: [] });
  });

  it("rolls the optimistic update back when markAsSeen fails", async () => {
    const before = { mail: [{ id: 1, seen: 0 }] };
    const unseenBefore = { email: [{ id: 1 }] };
    mockCache.set("all", before);
    mockCache.set("unseen", unseenBefore);
    setupWithMail({ mail: [] });
    render(<Mail />);

    let context: Rollback;
    await act(async () => {
      context = await capturedMarkSeenOnMutate?.();
    });
    act(() => capturedMarkSeenOnError?.(new Error("db"), undefined, context));

    expect(mockCache.get("all")).toBe(before);
    expect(mockCache.get("unseen")).toBe(unseenBefore);
  });

  it("shows success toast on markAsSeen success", async () => {
    const { ToastComponent } = jest.requireMock("../../components/ui");
    setupWithMail({ mail: [] });
    render(<Mail />);

    await act(async () => {
      await capturedMarkSeenOnSuccess?.();
    });

    expect(ToastComponent).toHaveBeenCalledWith({
      message: "Mail marked as seen",
      type: "success",
    });
  });

  it("shows error toast on markAsSeen error", () => {
    const { ToastComponent } = jest.requireMock("../../components/ui");
    setupWithMail({ mail: [] });
    render(<Mail />);

    capturedMarkSeenOnError?.();

    expect(ToastComponent).toHaveBeenCalledWith({
      message: "Database error",
      type: "error",
    });
  });
});

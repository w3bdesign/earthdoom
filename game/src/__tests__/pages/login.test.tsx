import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";

import SignInPanel from "@/app/(auth)/login/[[...index]]/SignInPanel";

const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

const mockUseUser = vi.fn();
vi.mock("@clerk/nextjs", () => ({
  useUser: () => mockUseUser(),
}));

vi.mock("@/app/(auth)/login/[[...index]]/SignInForm", () => ({
  __esModule: true,
  default: () => <div data-testid="sign-in-form" />,
}));

const mockPlayerQuery = vi.fn();
vi.mock("@/utils/api", () => ({
  api: {
    paUsers: {
      getPlayerByNick: {
        useQuery: (...args: unknown[]) => mockPlayerQuery(...args),
      },
    },
  },
}));

vi.mock("@/components/common/Loader/LoadingSpinner", () => ({
  __esModule: true,
  default: () => <div data-testid="spinner" />,
}));

describe("Login SignInPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPlayerQuery.mockReturnValue({ data: undefined, isLoading: false });
  });

  it.each([
    ["signed-out visitors", { user: null, isLoaded: true }],
    ["visitors while Clerk loads", { user: undefined, isLoaded: false }],
  ])("shows the sign-in form to %s, never a spinner", (_, clerkUser) => {
    mockUseUser.mockReturnValue(clerkUser);
    render(<SignInPanel />);
    expect(screen.getByTestId("sign-in-form")).toBeInTheDocument();
    expect(screen.queryByTestId("spinner")).not.toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("waits for the player lookup after signing in", () => {
    mockUseUser.mockReturnValue({
      user: { username: "admin" },
      isLoaded: true,
    });
    mockPlayerQuery.mockReturnValue({ data: undefined, isLoading: true });
    render(<SignInPanel />);
    expect(screen.getByTestId("spinner")).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("sends a signed-in player with a player record to the overview", () => {
    mockUseUser.mockReturnValue({
      user: { username: "admin" },
      isLoaded: true,
    });
    mockPlayerQuery.mockReturnValue({ data: { id: 1 }, isLoading: false });
    render(<SignInPanel />);
    expect(mockPush).toHaveBeenCalledWith("/");
  });

  it("does not send an existing player to addUser when the lookup fails", () => {
    mockUseUser.mockReturnValue({
      user: { username: "admin" },
      isLoaded: true,
    });
    mockPlayerQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      refetch: vi.fn(),
    });
    render(<SignInPanel />);
    expect(mockPush).not.toHaveBeenCalled();
    expect(
      screen.getByText("Could not load your player, please try again."),
    ).toBeInTheDocument();
  });

  it("retries the player lookup from the error state", () => {
    mockUseUser.mockReturnValue({
      user: { username: "admin" },
      isLoaded: true,
    });
    const refetch = vi.fn().mockResolvedValue(undefined);
    mockPlayerQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      refetch,
    });
    render(<SignInPanel />);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("sends a signed-in user without a player to addUser", () => {
    mockUseUser.mockReturnValue({ user: { username: "new" }, isLoaded: true });
    render(<SignInPanel />);
    expect(mockPush).toHaveBeenCalledWith("/addUser");
  });

  it("returns a signed-in player to the page they came from", () => {
    window.history.pushState(
      {},
      "",
      "/login?redirect_url=" +
        encodeURIComponent(`${window.location.origin}/mail?nick=Bob`),
    );
    mockUseUser.mockReturnValue({
      user: { username: "admin" },
      isLoaded: true,
    });
    mockPlayerQuery.mockReturnValue({ data: { id: 1 }, isLoading: false });
    render(<SignInPanel />);
    expect(mockPush).toHaveBeenCalledWith("/mail?nick=Bob");
    window.history.pushState({}, "", "/");
  });
});

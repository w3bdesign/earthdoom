import React from "react";
import { render, screen } from "@testing-library/react";

import SignInPanel from "@/app/(auth)/login/[[...index]]/SignInPanel";

const mockPush = jest.fn();
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

const mockUseUser = jest.fn();
jest.mock("@clerk/nextjs", () => ({
  useUser: () => mockUseUser(),
  ClerkLoading: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="clerk-loading">{children}</div>
  ),
  SignIn: (props: { path: string; signUpUrl: string }) => (
    <div data-testid="sign-in" data-path={props.path} data-sign-up={props.signUpUrl} />
  ),
}));

const mockPlayerQuery = jest.fn();
jest.mock("@/utils/api", () => ({
  api: {
    paUsers: {
      getPlayerByNick: { useQuery: (...args: unknown[]) => mockPlayerQuery(...args) },
    },
  },
}));

jest.mock("@/components/common/Loader/LoadingSpinner", () => ({
  __esModule: true,
  default: () => <div data-testid="spinner" />,
}));

describe("Login SignInPanel", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPlayerQuery.mockReturnValue({ data: undefined, isLoading: false });
  });

  it("shows the embedded Clerk sign-in to signed-out visitors, never a spinner", () => {
    mockUseUser.mockReturnValue({ user: null, isLoaded: true });
    render(<SignInPanel />);
    const signIn = screen.getByTestId("sign-in");
    expect(signIn).toHaveAttribute("data-path", "/login");
    expect(signIn).toHaveAttribute("data-sign-up", "/register");
    expect(screen.queryByTestId("spinner")).not.toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("shows a sign-in placeholder (not a spinner) while Clerk is still loading", () => {
    mockUseUser.mockReturnValue({ user: undefined, isLoaded: false });
    render(<SignInPanel />);
    expect(screen.getByTestId("clerk-loading")).toContainElement(
      screen.getByRole("status"),
    );
    expect(screen.getByText("Loading sign-in...")).toBeInTheDocument();
    expect(screen.queryByTestId("spinner")).not.toBeInTheDocument();
  });

  it("waits for the player lookup after signing in", () => {
    mockUseUser.mockReturnValue({ user: { username: "admin" }, isLoaded: true });
    mockPlayerQuery.mockReturnValue({ data: undefined, isLoading: true });
    render(<SignInPanel />);
    expect(screen.getByTestId("spinner")).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("sends a signed-in player with a player record to the overview", () => {
    mockUseUser.mockReturnValue({ user: { username: "admin" }, isLoaded: true });
    mockPlayerQuery.mockReturnValue({ data: { id: 1 }, isLoading: false });
    render(<SignInPanel />);
    expect(mockPush).toHaveBeenCalledWith("/");
  });

  it("sends a signed-in user without a player to addUser", () => {
    mockUseUser.mockReturnValue({ user: { username: "new" }, isLoaded: true });
    render(<SignInPanel />);
    expect(mockPush).toHaveBeenCalledWith("/addUser");
  });

  it("returns a signed-in player to the page they came from", () => {
    window.history.pushState({}, "", "/login?redirect_url=" + encodeURIComponent(`${window.location.origin}/mail?nick=Bob`));
    mockUseUser.mockReturnValue({ user: { username: "admin" }, isLoaded: true });
    mockPlayerQuery.mockReturnValue({ data: { id: 1 }, isLoading: false });
    render(<SignInPanel />);
    expect(mockPush).toHaveBeenCalledWith("/mail?nick=Bob");
    window.history.pushState({}, "", "/");
  });
});

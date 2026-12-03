import React from "react";
import { render, screen } from "@testing-library/react";

import Login from "@/app/(auth)/login/[[...index]]/page";

const mockPush = jest.fn();
jest.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

const mockUseUser = jest.fn();
jest.mock("@clerk/nextjs", () => ({
  useUser: () => mockUseUser(),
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

jest.mock("@/components/common/Layout", () => ({
  Layout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
jest.mock("@/components/common/Loader/LoadingSpinner", () => ({
  __esModule: true,
  default: () => <div data-testid="spinner" />,
}));

describe("Login page", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPlayerQuery.mockReturnValue({ data: undefined, isLoading: false });
  });

  it("shows the embedded Clerk sign-in to signed-out visitors", () => {
    mockUseUser.mockReturnValue({ user: null, isLoaded: true });
    render(<Login />);
    const signIn = screen.getByTestId("sign-in");
    expect(signIn).toHaveAttribute("data-path", "/login");
    expect(signIn).toHaveAttribute("data-sign-up", "/register");
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("shows a spinner while Clerk is still loading", () => {
    mockUseUser.mockReturnValue({ user: null, isLoaded: false });
    render(<Login />);
    expect(screen.getByTestId("spinner")).toBeInTheDocument();
    expect(screen.queryByTestId("sign-in")).not.toBeInTheDocument();
  });

  it("sends a signed-in player with a player record to the overview", () => {
    mockUseUser.mockReturnValue({ user: { username: "admin" }, isLoaded: true });
    mockPlayerQuery.mockReturnValue({ data: { id: 1 }, isLoading: false });
    render(<Login />);
    expect(mockPush).toHaveBeenCalledWith("/");
  });

  it("sends a signed-in user without a player to addUser", () => {
    mockUseUser.mockReturnValue({ user: { username: "new" }, isLoaded: true });
    render(<Login />);
    expect(mockPush).toHaveBeenCalledWith("/addUser");
  });

  it("returns a signed-in player to the page they came from", () => {
    window.history.pushState({}, "", "/login?redirect_url=" + encodeURIComponent(`${window.location.origin}/mail?nick=Bob`));
    mockUseUser.mockReturnValue({ user: { username: "admin" }, isLoaded: true });
    mockPlayerQuery.mockReturnValue({ data: { id: 1 }, isLoading: false });
    render(<Login />);
    expect(mockPush).toHaveBeenCalledWith("/mail?nick=Bob");
    window.history.pushState({}, "", "/");
  });
});

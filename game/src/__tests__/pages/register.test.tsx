import React from "react";
import { render, screen } from "@testing-library/react";

const mockSignedIn = { current: false };

jest.mock("@clerk/nextjs", () => ({
  SignUp: (props: { path: string; fallbackRedirectUrl: string }) => (
    <div data-testid="sign-up" data-path={props.path} data-redirect={props.fallbackRedirectUrl} />
  ),
  UserButton: () => <div data-testid="user-button" />,
  SignedIn: ({ children }: { children: React.ReactNode }) =>
    mockSignedIn.current ? <>{children}</> : null,
  SignedOut: ({ children }: { children: React.ReactNode }) =>
    mockSignedIn.current ? null : <>{children}</>,
}));

jest.mock("@/components/common/Layout", () => ({
  Layout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

import Register from "@/app/(auth)/register/[[...index]]/page";

describe("Register page", () => {
  it("shows the embedded Clerk sign-up to signed-out visitors, then sends them to addUser", () => {
    mockSignedIn.current = false;
    render(<Register />);
    const signUp = screen.getByTestId("sign-up");
    expect(signUp).toHaveAttribute("data-path", "/register");
    expect(signUp).toHaveAttribute("data-redirect", "/addUser");
    expect(screen.queryByTestId("user-button")).not.toBeInTheDocument();
  });

  it("shows the user button to signed-in users", () => {
    mockSignedIn.current = true;
    render(<Register />);
    expect(screen.getByTestId("user-button")).toBeInTheDocument();
    expect(screen.queryByTestId("sign-up")).not.toBeInTheDocument();
  });
});

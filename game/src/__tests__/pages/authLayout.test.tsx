import React from "react";
import { render, screen } from "@testing-library/react";

import AuthLayout from "@/app/(auth)/layout";

describe("(auth) layout", () => {
  it("renders the sign-in content with only the brand, no game navigation", () => {
    render(
      <AuthLayout>
        <div data-testid="clerk-form" />
      </AuthLayout>,
    );

    expect(screen.getByTestId("clerk-form")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Earth Doom" })).toHaveAttribute("href", "/");
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });
});

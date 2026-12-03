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
    const brand = screen.getByRole("link", { name: "Earth Doom" });
    expect(brand).toHaveAttribute("href", "/");
    // Logo badge is shown but hidden from screen readers (the name is the label)
    expect(brand.querySelector('[aria-hidden="true"]')).toHaveTextContent("E");
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });
});

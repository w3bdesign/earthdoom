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
    // The round logo is shown as decoration (empty alt); the wordmark is the label
    const logo = brand.querySelector("img");
    expect(logo).toHaveAttribute("alt", "");
    expect(logo).toHaveAttribute("width", "36");
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });
});

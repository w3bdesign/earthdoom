import { render, screen } from "@testing-library/react";

import Cost from "@/components/ui/Cost";
import Skeleton from "@/components/ui/Skeleton";
import { createMockPaPlayer } from "@/test-utils/players";

describe("Cost", () => {
  it("says Free when nothing is charged", () => {
    render(<Cost crystal={0} titanium={0} />);
    expect(screen.getByText("Free")).toBeInTheDocument();
  });

  it("lists only the non-zero parts", () => {
    render(<Cost crystal={0} titanium={250} />);
    expect(screen.getByText(/250 titanium/)).toBeInTheDocument();
    expect(screen.queryByText(/credits/)).not.toBeInTheDocument();
  });

  it("marks what the player can't afford", () => {
    const player = createMockPaPlayer({ crystal: 100, metal: 10_000 });
    render(<Cost crystal={500} titanium={200} player={player} />);
    expect(screen.getByText(/500 credits/)).toHaveClass("text-hostile");
    expect(screen.getByText(/200 titanium/)).toHaveClass("text-ink");
  });

  it("does not mark anything without a player", () => {
    render(<Cost crystal={500} titanium={0} />);
    expect(screen.getByText(/500 credits/)).toHaveClass("text-ink");
  });
});

describe("Skeleton", () => {
  it("renders with no extra classes by default", () => {
    const { container } = render(<Skeleton />);
    expect(container.firstChild).toHaveClass("animate-pulse");
  });
});

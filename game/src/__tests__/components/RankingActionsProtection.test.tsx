import { render, screen } from "@testing-library/react";
import RankingActions from "@/components/ui/tables/RankingActions";
import { createMockPaPlayer } from "@/test-utils/players";

vi.mock("@/components/ui/tables/constants/NEWBIE_PROTECTION", () => ({
  ENABLE_NEWBIE_PROTECTION: true,
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

vi.mock("@clerk/nextjs", () => ({
  useUser: () => ({ user: { username: "CurrentUser" } }),
}));

describe("RankingActions with newbie protection on", () => {
  const currentPlayer = createMockPaPlayer({ astropods: 1 });

  it("disables attacking a protected player and says for how long", () => {
    render(
      <RankingActions
        playerNick="Newbie"
        newbie={12}
        currentPlayer={currentPlayer}
      />,
    );
    const attack = screen.getByRole("button", {
      name: "Player is protected for 12 more ticks",
    });
    expect(attack).toBeDisabled();
  });

  it("allows attacking once protection has run out", () => {
    render(
      <RankingActions
        playerNick="Veteran"
        newbie={0}
        currentPlayer={currentPlayer}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Attack Veteran" }),
    ).toBeEnabled();
  });
});

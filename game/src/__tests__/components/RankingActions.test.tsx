import { type ComponentProps } from "react";
import { render, screen } from "@testing-library/react";
import RankingActions from "../../components/ui/tables/RankingActions";
import { createMockPaPlayer } from "../../test-utils/players";

vi.mock("@clerk/nextjs", () => ({
  useUser: () => ({
    user: { username: "CurrentUser" },
  }),
}));

describe("RankingActions", () => {
  const defaultPlayer = createMockPaPlayer({
    astropods: 10,
    infinitys: 5,
    wraiths: 3,
    warfrigs: 2,
    destroyers: 1,
    scorpions: 1,
  });

  const defaultProps = {
    playerNick: "OtherPlayer",
    newbie: 0,
    currentPlayer: defaultPlayer,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  const noTroops = createMockPaPlayer({
    astropods: 0,
    infinitys: 0,
    wraiths: 0,
    warfrigs: 0,
    destroyers: 0,
    scorpions: 0,
  });

  it('shows "You" instead of actions for the current user', () => {
    render(<RankingActions {...defaultProps} playerNick="CurrentUser" />);
    expect(screen.getByText("You")).toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("renders mail button for other players", () => {
    render(<RankingActions {...defaultProps} />);
    const mailButton = screen.getByRole("link", { name: "Mail OtherPlayer" });
    expect(mailButton).toHaveTextContent("Mail");
  });

  it("links mail to mail page", () => {
    render(<RankingActions {...defaultProps} />);
    expect(
      screen.getByRole("link", { name: "Mail OtherPlayer" }),
    ).toHaveAttribute("href", "/mail?nick=OtherPlayer");
  });

  it("URL-encodes nicks with reserved characters in every action", () => {
    render(<RankingActions {...defaultProps} playerNick="A&B x+y" />);
    const hrefs = screen
      .getAllByRole("link")
      .map((link) => link.getAttribute("href"));
    expect(hrefs).toEqual([
      "/mail?nick=A%26B%20x%2By",
      "/spying?target=A%26B%20x%2By",
      "/military?target=A%26B%20x%2By&action=attack",
      "/military?target=A%26B%20x%2By&action=defend",
    ]);
    // Round-trips through URLSearchParams back to the exact nick
    expect(new URLSearchParams("nick=A%26B%20x%2By").get("nick")).toBe(
      "A&B x+y",
    );
  });

  it("renders attack and defend buttons when player has troops", () => {
    render(<RankingActions {...defaultProps} />);
    expect(
      screen.getByRole("link", { name: "Attack OtherPlayer" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Defend OtherPlayer" }),
    ).toBeInTheDocument();
  });

  it("does not render attack and defend buttons when player has no troops", () => {
    render(<RankingActions {...defaultProps} currentPlayer={noTroops} />);
    expect(screen.queryByRole("link", { name: /^Attack/ })).toBeNull();
    expect(screen.queryByRole("link", { name: /^Defend/ })).toBeNull();
  });

  it("links attack to military attack page", () => {
    render(<RankingActions {...defaultProps} />);
    expect(
      screen.getByRole("link", { name: "Attack OtherPlayer" }),
    ).toHaveAttribute("href", "/military?target=OtherPlayer&action=attack");
  });

  it("links defend to military defend page", () => {
    render(<RankingActions {...defaultProps} />);
    expect(
      screen.getByRole("link", { name: "Defend OtherPlayer" }),
    ).toHaveAttribute("href", "/military?target=OtherPlayer&action=defend");
  });

  it("uses icons, not emoji, for the actions", () => {
    render(<RankingActions {...defaultProps} />);
    screen.getAllByRole("link").forEach((button) => {
      expect(button.querySelector("svg")).toBeInTheDocument();
      expect(button.textContent).not.toMatch(/\p{Extended_Pictographic}/u);
    });
  });

  it("still shows mail button even with no troops", () => {
    render(<RankingActions {...defaultProps} currentPlayer={noTroops} />);
    expect(
      screen.getByRole("link", { name: "Mail OtherPlayer" }),
    ).toBeInTheDocument();
  });

  it("gives every action a tooltip that matches its name", () => {
    render(<RankingActions {...defaultProps} />);
    screen.getAllByRole("link").forEach((button) => {
      expect(button).toHaveAttribute(
        "title",
        button.getAttribute("aria-label"),
      );
    });
  });

  it("attack stays a link when newbie protection is off (ENABLE_NEWBIE_PROTECTION = false)", () => {
    render(<RankingActions {...defaultProps} newbie={50} />);
    expect(
      screen.getByRole("link", { name: "Attack OtherPlayer" }),
    ).toBeInTheDocument();
  });

  it("links spy to the spying page, even with no troops", () => {
    render(<RankingActions {...defaultProps} currentPlayer={noTroops} />);
    expect(
      screen.getByRole("link", { name: "Spy on OtherPlayer" }),
    ).toHaveAttribute("href", "/spying?target=OtherPlayer");
  });

  it("defaults to no newbie protection when the flag is omitted", () => {
    // `newbie` is required in the props type, but callers outside TS may omit it
    const props = {
      playerNick: "OtherPlayer",
      currentPlayer: defaultPlayer,
    } as unknown as ComponentProps<typeof RankingActions>;
    render(<RankingActions {...props} />);
    expect(
      screen.getByRole("link", { name: "Attack OtherPlayer" }),
    ).toBeInTheDocument();
  });
});

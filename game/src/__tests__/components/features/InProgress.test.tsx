import { render, screen } from "@testing-library/react";

import InProgress from "@/components/features/Overview/InProgress";
import { BUILDINGS } from "@/components/features/Construct/constants/BUILDINGS";
import { RESEARCH } from "@/components/features/Research/constants/RESEARCH";
import { PRODUCTION } from "@/components/features/Production/constants/PRODUCTION";
import { createMockPaPlayer } from "@/test-utils/players";
import { type PaPlayer } from "@/types/player";

const player = (overrides: Record<string, number> = {}) =>
  ({ ...createMockPaPlayer(), ...overrides }) as unknown as PaPlayer;

describe("InProgress", () => {
  it("points to Construct and Production when nothing is running", () => {
    render(<InProgress paPlayer={player()} />);
    expect(
      screen.getByText(/Nothing is being built, researched or trained/),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Construct" })).toHaveAttribute(
      "href",
      "/construct",
    );
  });

  it("lists running jobs soonest first, with tick counts", () => {
    const building = BUILDINGS[0]!;
    const research = RESEARCH[0]!;
    const unit = PRODUCTION[0]!;
    render(
      <InProgress
        paPlayer={player({
          // 1 means finished, so it must not be listed
          [BUILDINGS[1]!.buildingFieldName]: 1,
          [building.buildingFieldName]: 5,
          [research.buildingFieldName]: 2,
          [unit.buildingFieldName]: 1200,
          [unit.buildingFieldNameETA]: 1,
        })}
      />,
    );
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[0]).toHaveTextContent(`× ${unit.buildingName}`);
    expect(items[0]).toHaveTextContent("Production");
    expect(items[0]).toHaveTextContent(/1 tick$/);
    expect(items[1]).toHaveTextContent(research.buildingName);
    expect(items[1]).toHaveTextContent("2 ticks");
    expect(items[2]).toHaveTextContent(building.buildingName);
    expect(items[2]).toHaveTextContent("Construction");
    expect(screen.queryByText(BUILDINGS[1]!.buildingName)).toBeNull();
  });
});

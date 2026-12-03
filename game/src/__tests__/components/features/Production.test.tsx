import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";

import Production from "@/components/features/Production/Production";
import { ToastComponent } from "@/components/ui";
import { createMockPaPlayer } from "@/test-utils/players";
import type { PaPlayer } from "@/types/player";

const mockMutate = jest.fn();
const mockInvalidate = jest.fn().mockResolvedValue(undefined);
const mockUseUser = jest.fn();
let mockIsPending = false;
let capturedOptions:
  { onSuccess: () => Promise<void>; onError: () => void } | undefined;

jest.mock("@clerk/nextjs", () => ({
  useUser: () => mockUseUser(),
}));

jest.mock("@/utils/api", () => ({
  api: {
    useUtils: () => ({
      paUsers: { getPlayerByNick: { invalidate: mockInvalidate } },
    }),
    paUsers: {
      produceUnit: {
        useMutation: (options: typeof capturedOptions) => {
          capturedOptions = options;
          return { mutate: mockMutate, isPending: mockIsPending };
        },
      },
    },
  },
}));

jest.mock("@/components/ui", () => ({
  Button: ({ children, ...props }: React.ComponentProps<"button">) => (
    <button {...props}>{children}</button>
  ),
  ToastComponent: jest.fn(),
}));

// Two units: one paid in credits only, one that also costs titanium and needs a war factory
jest.mock("@/components/features/Production/constants/PRODUCTION", () => ({
  PRODUCTION: [
    {
      buildingId: 1,
      buildingName: "Light infantry",
      buildingDescription: "Fast unit",
      buildingFieldName: "p_infinitys",
      buildingFieldNameETA: "p_infinitys_eta",
      buildingRequirement: "c_airport",
      buildingETA: 10,
      buildingCost: "300c",
      buildingCostCrystal: 300,
      buildingCostTitanium: 0,
    },
    {
      buildingId: 2,
      buildingName: "Destroyer",
      buildingDescription: "Heavy unit",
      buildingFieldName: "p_destroyers",
      buildingFieldNameETA: "p_destroyers_eta",
      buildingRequirement: "c_warfactory",
      buildingETA: 20,
      buildingCost: "1000c 500t",
      buildingCostCrystal: 1000,
      buildingCostTitanium: 500,
    },
  ],
}));

const toast = ToastComponent as jest.Mock;

const makePlayer = (overrides: Record<string, unknown> = {}) =>
  ({
    ...createMockPaPlayer({ id: 7, crystal: 3000, metal: 1000 }),
    c_airport: 1,
    c_warfactory: 1,
    p_infinitys: 0,
    p_infinitys_eta: 0,
    p_destroyers: 0,
    p_destroyers_eta: 0,
    ...overrides,
  }) as unknown as PaPlayer;

const rowFor = (name: string) =>
  screen.getByRole("cell", { name: new RegExp(`^${name}`) }).closest("tr")!;

describe("Production", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockIsPending = false;
    capturedOptions = undefined;
    mockUseUser.mockReturnValue({ isLoaded: true });
  });

  it("shows a loading row until Clerk has loaded", () => {
    mockUseUser.mockReturnValue({ isLoaded: false });
    render(<Production paPlayer={makePlayer()} />);
    expect(screen.getAllByText("Loading user data...")).toHaveLength(2);
  });

  it("hides units whose required building has not been built", () => {
    render(<Production paPlayer={makePlayer({ c_warfactory: 0 })} />);
    expect(screen.getByText("Light infantry")).toBeInTheDocument();
    expect(screen.queryByText("Destroyer")).not.toBeInTheDocument();
  });

  it("pre-fills the amount with the most the player can afford", () => {
    render(<Production paPlayer={makePlayer()} />);
    // 3000 credits / 300 = 10; min(3000 / 1000, 1000 / 500) = 2
    expect(
      screen.getByRole("spinbutton", { name: "Amount of Light infantry" }),
    ).toHaveValue(10);
    expect(
      screen.getByRole("spinbutton", { name: "Amount of Destroyer" }),
    ).toHaveValue(2);
  });

  it("starts training with the entered amount", () => {
    render(<Production paPlayer={makePlayer()} />);
    const row = rowFor("Destroyer");
    fireEvent.change(within(row).getByRole("spinbutton"), {
      target: { value: "2" },
    });
    fireEvent.click(within(row).getByRole("button", { name: "Train" }));

    expect(mockMutate).toHaveBeenCalledWith({
      buildingFieldName: "p_destroyers",
      buildingFieldNameETA: "p_destroyers_eta",
      buildingCostCrystal: 1000,
      buildingCostTitanium: 500,
      unitAmount: 2,
      buildingETA: 20,
    });
  });

  it("rejects an amount of zero", () => {
    render(<Production paPlayer={makePlayer()} />);
    const row = rowFor("Light infantry");
    fireEvent.change(within(row).getByRole("spinbutton"), {
      target: { value: "0" },
    });
    fireEvent.click(within(row).getByRole("button", { name: "Train" }));

    expect(toast).toHaveBeenCalledWith({
      message: "Needs to be more than 0",
      type: "error",
    });
    expect(mockMutate).not.toHaveBeenCalled();
  });

  it("rejects an amount the player cannot afford", () => {
    render(<Production paPlayer={makePlayer()} />);
    const row = rowFor("Light infantry");
    fireEvent.change(within(row).getByRole("spinbutton"), {
      target: { value: "11" },
    });
    fireEvent.click(within(row).getByRole("button", { name: "Train" }));

    expect(toast).toHaveBeenCalledWith({
      message: "You can not afford this",
      type: "error",
    });
    expect(mockMutate).not.toHaveBeenCalled();
  });

  it("does nothing for a player without an id", () => {
    render(<Production paPlayer={makePlayer({ id: 0 })} />);
    fireEvent.click(
      within(rowFor("Light infantry")).getByRole("button", { name: "Train" }),
    );
    expect(toast).not.toHaveBeenCalled();
    expect(mockMutate).not.toHaveBeenCalled();
  });

  it("disables Train and says what is missing when one unit is unaffordable", () => {
    render(<Production paPlayer={makePlayer({ crystal: 200, metal: 100 })} />);

    const infantry = rowFor("Light infantry");
    expect(
      within(infantry).getByRole("button", { name: "Train" }),
    ).toBeDisabled();
    expect(
      within(infantry).getByText("Need 100 more credits"),
    ).toBeInTheDocument();

    const destroyer = rowFor("Destroyer");
    expect(
      within(destroyer).getByText(
        "Need 800 more credits and 400 more titanium",
      ),
    ).toBeInTheDocument();
  });

  it("shows units in training with their remaining ETA", () => {
    render(
      <Production
        paPlayer={makePlayer({ p_infinitys: 1500, p_infinitys_eta: 4 })}
      />,
    );
    const row = rowFor("Light infantry");
    expect(within(row).getByText(/1,500\s+in\s+training/)).toBeInTheDocument();
    expect(within(row).getByText("ETA 4 ticks")).toBeInTheDocument();
    expect(within(row).getAllByText("4 ticks")).not.toHaveLength(0);
    expect(within(row).queryByRole("button", { name: "Train" })).toBeNull();
  });

  it("shows the unit's base ETA when nothing is in training", () => {
    render(<Production paPlayer={makePlayer()} />);
    expect(
      within(rowFor("Destroyer")).getAllByText("20 ticks"),
    ).not.toHaveLength(0);
  });

  it("shows a starting state while the mutation is pending", () => {
    mockIsPending = true;
    render(<Production paPlayer={makePlayer()} />);
    const row = rowFor("Light infantry");
    expect(within(row).getAllByText(/Starting \.\.\./)).toHaveLength(2);
    expect(within(row).queryByRole("spinbutton")).toBeNull();
  });

  it("toasts and refreshes the player after training starts", async () => {
    render(<Production paPlayer={makePlayer()} />);
    await capturedOptions?.onSuccess();
    expect(toast).toHaveBeenCalledWith({
      message: "Training started",
      type: "success",
    });
    expect(mockInvalidate).toHaveBeenCalled();
  });

  it("toasts when the server rejects the order", () => {
    render(<Production paPlayer={makePlayer()} />);
    capturedOptions?.onError();
    expect(toast).toHaveBeenCalledWith({
      message: "Database error",
      type: "error",
    });
  });
});

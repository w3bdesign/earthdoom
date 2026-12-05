import type { Mock } from "vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import ActionButton from "../../components/ui/tables/AdvancedDataTable/ActionButton";
import { createMockPaPlayer } from "../../test-utils/players";
import type { Building } from "../../components/features/Construct/types/types";

vi.mock("../../components/ui/notifications/ToastComponent", () => ({
  __esModule: true,
  ToastComponent: vi.fn(),
}));

import { ToastComponent } from "../../components/ui/notifications/ToastComponent";
const mockToast = ToastComponent as Mock;

// --- Shared Fixtures & Helpers ---

const mockMutate = vi.fn();

function createBuilding(overrides: Partial<Building> = {}): Building {
  return {
    buildingId: 1,
    buildingName: "Test Building",
    buildingDescription: "A test building",
    buildingFieldName: "c_crystal",
    buildingETA: 3,
    buildingCost: "100 credits",
    buildingCostCrystal: 100,
    buildingCostTitanium: 50,
    needsFieldName: 0,
    hasInputField: undefined,
    ...overrides,
  };
}

const defaultPlayer = createMockPaPlayer({ crystal: 5000, metal: 3000 });
const defaultBuilding = createBuilding();

const defaultProps = {
  isLoading: false,
  paPlayer: [defaultPlayer],
  building: defaultBuilding,
  mutate: mockMutate,
  actionText: "Build",
};

function renderInTable(ui: React.ReactElement) {
  return render(
    <table>
      <tbody>
        <tr>
          <td>{ui}</td>
        </tr>
      </tbody>
    </table>,
  );
}

// --- Tests ---

beforeEach(() => {
  vi.clearAllMocks();
});

describe("ActionButton - null rendering", () => {
  it("renders null when player is undefined", () => {
    const { container } = renderInTable(
      <ActionButton {...defaultProps} paPlayer={[]} />,
    );
    expect(container.querySelector("td")).toBeEmptyDOMElement();
  });

  it("renders null when building is undefined", () => {
    const { container } = renderInTable(
      <ActionButton {...defaultProps} building={undefined} />,
    );
    expect(container.querySelector("td")).toBeEmptyDOMElement();
  });
});

describe("ActionButton - button rendering", () => {
  it("renders a Build button when player can afford it", () => {
    renderInTable(<ActionButton {...defaultProps} />);
    expect(screen.getByRole("button", { name: "Build" })).toBeInTheDocument();
  });

  it("uses actionText prop for button label", () => {
    renderInTable(<ActionButton {...defaultProps} actionText="Train" />);
    expect(screen.getByRole("button", { name: "Train" })).toBeInTheDocument();
  });

  it("shows button when needsFieldName is 0 (skip field name check)", () => {
    const building = createBuilding({ needsFieldName: 0 });
    renderInTable(<ActionButton {...defaultProps} building={building} />);
    expect(screen.getByRole("button", { name: "Build" })).toBeInTheDocument();
  });

  it("shows button when building field value is 0 and needsFieldName is set", () => {
    const building = createBuilding({
      needsFieldName: 1,
      buildingFieldName: "c_crystal",
    });
    const player = createMockPaPlayer({
      crystal: 5000,
      metal: 3000,
      c_crystal: 0,
    });
    renderInTable(
      <ActionButton
        {...defaultProps}
        paPlayer={[player]}
        building={building}
      />,
    );
    expect(screen.getByRole("button", { name: "Build" })).toBeInTheDocument();
  });
});

describe("ActionButton - disabled states", () => {
  it("disables button when isLoading is true", () => {
    renderInTable(<ActionButton {...defaultProps} isLoading={true} />);
    expect(screen.getByRole("button", { name: "Build" })).toBeDisabled();
  });

  it("disables button when disabled prop is true", () => {
    renderInTable(<ActionButton {...defaultProps} disabled={true} />);
    expect(screen.getByRole("button", { name: "Build" })).toBeDisabled();
  });

  it("disables button when player cannot afford the building", () => {
    const poorPlayer = createMockPaPlayer({ crystal: 0, metal: 0 });
    renderInTable(<ActionButton {...defaultProps} paPlayer={[poorPlayer]} />);
    expect(screen.getByRole("button", { name: "Build" })).toBeDisabled();
  });
});

describe("ActionButton - click behavior", () => {
  it("calls mutate with correct parameters when clicked", () => {
    const building = createBuilding({
      hasInputField: undefined,
      needsFieldName: 0,
    });
    renderInTable(<ActionButton {...defaultProps} building={building} />);
    fireEvent.click(screen.getByRole("button", { name: "Build" }));
    // Only what to build: cost and ETA are decided by the server
    expect(mockMutate).toHaveBeenCalledWith({ buildingFieldName: "c_crystal" });
  });

  it("allows free buildings without input field to be built (Tax collectors case)", () => {
    const freeBuilding = createBuilding({
      buildingName: "Tax collectors",
      buildingCostCrystal: 0,
      buildingCostTitanium: 0,
      hasInputField: undefined, // No input field needed
      needsFieldName: 0,
    });
    renderInTable(<ActionButton {...defaultProps} building={freeBuilding} />);
    fireEvent.click(screen.getByRole("button", { name: "Build" }));

    // Should NOT show quantity error for free buildings without input field
    expect(mockToast).not.toHaveBeenCalledWith({
      message: "Quantity needs to be more than 0",
      type: "error",
    });

    // Should call mutate successfully
    // Only what to build: cost and ETA are decided by the server
    expect(mockMutate).toHaveBeenCalledWith({ buildingFieldName: "c_crystal" });
  });

  it("shows toast error when hasInputField and amount is 0", () => {
    const building = createBuilding({ hasInputField: 1 });
    const inputRef = React.createRef<HTMLInputElement>();
    renderInTable(
      <ActionButton
        {...defaultProps}
        building={building}
        inputAmountRef={inputRef}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Build" }));
    expect(mockToast).toHaveBeenCalledWith({
      message: "Quantity needs to be more than 0",
      type: "error",
    });
    expect(mockMutate).not.toHaveBeenCalled();
  });

  it("shows toast error when player cannot afford the amount requested", () => {
    const limitedPlayer = createMockPaPlayer({ crystal: 500, metal: 300 });
    const building = createBuilding({
      hasInputField: 1,
      buildingCostCrystal: 100,
      buildingCostTitanium: 50,
    });
    const inputRef = {
      current: { value: "10" },
    } as React.RefObject<HTMLInputElement>;
    renderInTable(
      <ActionButton
        {...defaultProps}
        paPlayer={[limitedPlayer]}
        building={building}
        inputAmountRef={inputRef}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Build" }));
    expect(mockToast).toHaveBeenCalledWith({
      message: "You can not afford this",
      type: "error",
    });
    expect(mockMutate).not.toHaveBeenCalled();
  });

  it("sends only the field and amount for items with a quantity", () => {
    const building = createBuilding({ hasInputField: 1 });
    const inputRef = {
      current: { value: "2" },
    } as React.RefObject<HTMLInputElement>;
    renderInTable(
      <ActionButton
        {...defaultProps}
        building={building}
        inputAmountRef={inputRef}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Build" }));
    expect(mockMutate).toHaveBeenCalledWith({
      buildingFieldName: "c_crystal",
      unitAmount: 2,
    });
  });
});

describe("ActionButton - building progress status", () => {
  it("shows status text when building is in progress", () => {
    const building = createBuilding({
      needsFieldName: 1,
      buildingFieldName: "c_crystal",
    });
    const player = createMockPaPlayer({
      crystal: 5000,
      metal: 3000,
      c_crystal: 5,
    });
    renderInTable(
      <ActionButton
        {...defaultProps}
        paPlayer={[player]}
        building={building}
      />,
    );
    expect(screen.getByText("5 ticks left")).toBeInTheDocument();
  });

  it('shows "Done" when building field value is 1', () => {
    const building = createBuilding({
      needsFieldName: 1,
      buildingFieldName: "c_crystal",
    });
    const player = createMockPaPlayer({
      crystal: 5000,
      metal: 3000,
      c_crystal: 1,
    });
    renderInTable(
      <ActionButton
        {...defaultProps}
        paPlayer={[player]}
        building={building}
      />,
    );
    expect(screen.getByText("Done")).toBeInTheDocument();
  });

  it("hides button when building is already in progress and needsFieldName is set", () => {
    const building = createBuilding({
      needsFieldName: 1,
      buildingFieldName: "c_crystal",
    });
    const player = createMockPaPlayer({
      crystal: 5000,
      metal: 3000,
      c_crystal: 3,
    });
    renderInTable(
      <ActionButton
        {...defaultProps}
        paPlayer={[player]}
        building={building}
      />,
    );
    expect(
      screen.queryByRole("button", { name: "Build" }),
    ).not.toBeInTheDocument();
  });
});

describe("ActionButton - affordability hint", () => {
  it("explains what is missing when player cannot afford building", () => {
    const poorPlayer = createMockPaPlayer({ crystal: 10, metal: 5 });
    const building = createBuilding({
      buildingCostCrystal: 100,
      buildingCostTitanium: 50,
    });
    const { container } = renderInTable(
      <ActionButton
        {...defaultProps}
        paPlayer={[poorPlayer]}
        building={building}
      />,
    );
    expect(container).toBeTruthy();
    const hint = screen.getByText("Need 90 more credits and 45 more titanium");
    const button = screen.getByRole("button", { name: "Build" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-describedby", hint.id);
    expect(button).toHaveAttribute("title", hint.textContent);
  });

  it("hides a resource shortfall visually, since the cost already shows it", () => {
    const poorPlayer = createMockPaPlayer({ crystal: 10, metal: 5 });
    renderInTable(<ActionButton {...defaultProps} paPlayer={[poorPlayer]} />);
    expect(screen.getByText(/^Need /)).toHaveClass("sr-only");
  });

  it("shows a land shortfall as visible muted text", () => {
    const landlessPlayer = createMockPaPlayer({
      crystal: 5000,
      metal: 3000,
      ui_roids: 0,
    });
    renderInTable(
      <ActionButton
        {...defaultProps}
        paPlayer={[landlessPlayer]}
        considerLand={true}
      />,
    );
    const hint = screen.getByText("No undeveloped land");
    expect(hint).not.toHaveClass("sr-only");
    expect(hint).toHaveClass("text-muted");
  });

  it("shows the in-progress label while loading", () => {
    renderInTable(
      <ActionButton
        {...defaultProps}
        isLoading={true}
        actionInProgress="Building ..."
      />,
    );
    expect(screen.getByRole("button", { name: "Building ..." })).toBeDisabled();
  });

  it("shows no hint when player can afford building and not loading", () => {
    renderInTable(<ActionButton {...defaultProps} />);
    expect(screen.queryByText(/^Need /)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Build" })).not.toHaveAttribute(
      "aria-describedby",
    );
  });
  it("renders nothing for a one-off item with an unexpected status value", () => {
    const player = createMockPaPlayer({ c_crystal: -1 } as never);
    const { container } = renderInTable(
      <ActionButton
        {...defaultProps}
        paPlayer={[player]}
        building={createBuilding({ needsFieldName: "c_metal" as never })}
      />,
    );
    expect(container.querySelector("td")).toBeEmptyDOMElement();
  });

  it("ignores clicks while the player has no id yet", () => {
    const player = createMockPaPlayer({ id: 0, crystal: 5000, metal: 3000 });
    renderInTable(<ActionButton {...defaultProps} paPlayer={[player]} />);
    fireEvent.click(screen.getByRole("button", { name: "Build" }));
    expect(mockMutate).not.toHaveBeenCalled();
    expect(mockToast).not.toHaveBeenCalled();
  });
});

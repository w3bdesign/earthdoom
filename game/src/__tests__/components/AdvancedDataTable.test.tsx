import React from "react";
import { render, screen } from "@testing-library/react";
import AdvancedDataTable from "../../components/ui/tables/AdvancedDataTable/AdvancedDataTable";
import { createMockPaPlayer } from "../../test-utils/players";
import type { AdvancedTableColumn } from "../../components/ui/tables/AdvancedDataTable/AdvancedDataTable";
import type { Building } from "../../components/features/Construct/types/types";

jest.mock("../../components/ui/notifications/ToastComponent", () => ({
  __esModule: true,
  ToastComponent: jest.fn(),
}));

// --- Shared Fixtures ---

const defaultPlayer = createMockPaPlayer({ crystal: 5000, metal: 3000 });

const defaultColumns: AdvancedTableColumn[] = [
  { label: "Name", accessor: "nick" },
  { label: "Crystal", accessor: "crystal" },
  { label: "Metal", accessor: "metal" },
];

const defaultProps = {
  columns: defaultColumns,
  data: [defaultPlayer],
  caption: "Test Table",
};

function createBuildingFixture(overrides: Partial<Building> = {}): Building {
  return {
    buildingId: 1,
    buildingName: "Test Building",
    buildingDescription: "A test",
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

// --- Tests ---

describe("AdvancedDataTable - rendering structure", () => {
  it("renders the table caption", () => {
    render(<AdvancedDataTable {...defaultProps} />);
    expect(screen.getByText("Test Table")).toBeInTheDocument();
  });

  it("renders column headers", () => {
    render(<AdvancedDataTable {...defaultProps} />);
    expect(screen.getByText("Name")).toBeInTheDocument();
    expect(screen.getByText("Crystal")).toBeInTheDocument();
    expect(screen.getByText("Metal")).toBeInTheDocument();
  });

  it("renders proper table structure", () => {
    const { container } = render(<AdvancedDataTable {...defaultProps} />);
    expect(container.querySelector("table")).toBeInTheDocument();
    expect(container.querySelector("thead")).toBeInTheDocument();
    expect(container.querySelector("tbody")).toBeInTheDocument();
    expect(container.querySelector("caption")).toBeInTheDocument();
  });

  it("renders correct number of columns in header", () => {
    const { container } = render(<AdvancedDataTable {...defaultProps} />);
    const thElements = container.querySelectorAll("th");
    expect(thElements).toHaveLength(3);
  });

  it("renders correct number of cells per row", () => {
    const { container } = render(<AdvancedDataTable {...defaultProps} />);
    const rows = container.querySelectorAll("tbody tr");
    expect(rows).toHaveLength(1);
    const cells = rows[0]?.querySelectorAll("td");
    expect(cells).toHaveLength(3);
  });

  it("renders one column header per column", () => {
    render(<AdvancedDataTable {...defaultProps} />);
    const headers = screen.getAllByRole("columnheader");
    expect(headers.map((h) => h.textContent)).toEqual([
      "Name",
      "Crystal",
      "Metal",
    ]);
  });

  it("renders empty tbody when data is empty", () => {
    const { container } = render(
      <AdvancedDataTable columns={defaultColumns} data={[]} caption="Empty" />,
    );
    const tbody = container.querySelector("tbody");
    expect(tbody).toBeInTheDocument();
    expect(tbody?.children.length).toBe(0);
  });
});

describe("AdvancedDataTable - data rendering", () => {
  it("renders data from the data prop using string accessors", () => {
    render(<AdvancedDataTable {...defaultProps} />);
    expect(screen.getByText("TestPlayer")).toBeInTheDocument();
    expect(screen.getByText("5,000")).toBeInTheDocument();
    expect(screen.getByText("3,000")).toBeInTheDocument();
  });

  it("renders multiple rows with multiple data entries", () => {
    const player1 = createMockPaPlayer({ nick: "Player1", crystal: 100 });
    const player2 = createMockPaPlayer({ nick: "Player2", crystal: 200 });
    render(<AdvancedDataTable {...defaultProps} data={[player1, player2]} />);
    expect(screen.getByText("Player1")).toBeInTheDocument();
    expect(screen.getByText("Player2")).toBeInTheDocument();
  });

  it("uses renderData instead of data when provided", () => {
    const renderData: Building[] = [
      createBuildingFixture({
        buildingName: "Crystal Mine",
        buildingCost: "100 credits",
      }),
    ];
    const columns: AdvancedTableColumn[] = [
      { label: "Building", accessor: "buildingName" },
      { label: "Cost", accessor: "buildingCost" },
    ];
    render(
      <AdvancedDataTable
        columns={columns}
        data={[defaultPlayer]}
        caption="Buildings"
        renderData={renderData}
      />,
    );
    expect(screen.getByText("Crystal Mine")).toBeInTheDocument();
    // Shown in the Cost column and repeated under the name for small screens
    expect(screen.getAllByText("100 credits").length).toBeGreaterThan(0);
  });
});

describe("AdvancedDataTable - accessor types", () => {
  it("renders with function accessor", () => {
    const columns: AdvancedTableColumn[] = [
      {
        label: "Custom",
        accessor: (row) => (
          <span data-testid="custom-cell">{String(row.nick)}</span>
        ),
      },
    ];
    render(
      <AdvancedDataTable
        columns={columns}
        data={[defaultPlayer]}
        caption="Custom"
      />,
    );
    expect(screen.getByTestId("custom-cell")).toBeInTheDocument();
    expect(screen.getByTestId("custom-cell")).toHaveTextContent("TestPlayer");
  });

  it("renders with JSX Element accessor", () => {
    const columns: AdvancedTableColumn[] = [
      {
        label: "Static",
        accessor: <span data-testid="static-element">Static Content</span>,
      },
    ];
    render(
      <AdvancedDataTable
        columns={columns}
        data={[defaultPlayer]}
        caption="Static"
      />,
    );
    expect(screen.getByTestId("static-element")).toBeInTheDocument();
  });
});

describe("AdvancedDataTable - action button integration", () => {
  it("does not render action button when action is not provided", () => {
    const columns: AdvancedTableColumn[] = [
      { label: "Action", accessor: "", type: "button" },
    ];
    render(
      <AdvancedDataTable
        columns={columns}
        data={[defaultPlayer]}
        caption="No Action"
      />,
    );
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("renders action button when action and actionText are provided", () => {
    const renderData: Building[] = [createBuildingFixture()];
    const columns: AdvancedTableColumn[] = [
      { label: "Name", accessor: "buildingName" },
      { label: "Action", accessor: "", type: "button" },
    ];
    render(
      <AdvancedDataTable
        columns={columns}
        data={[defaultPlayer]}
        caption="With Action"
        renderData={renderData}
        action={jest.fn()}
        actionText="Build"
      />,
    );
    expect(screen.getByRole("button", { name: "Build" })).toBeInTheDocument();
  });

  it("defaults isLoading to false", () => {
    const renderData: Building[] = [createBuildingFixture()];
    const columns: AdvancedTableColumn[] = [
      { label: "Action", accessor: "", type: "button" },
    ];
    render(
      <AdvancedDataTable
        columns={columns}
        data={[defaultPlayer]}
        caption="Loading Test"
        renderData={renderData}
        action={jest.fn()}
        actionText="Build"
      />,
    );
    expect(screen.getByRole("button", { name: "Build" })).not.toBeDisabled();
  });

  it("disables action button when isLoading is true", () => {
    const renderData: Building[] = [createBuildingFixture()];
    const columns: AdvancedTableColumn[] = [
      { label: "Action", accessor: "", type: "button" },
    ];
    render(
      <AdvancedDataTable
        columns={columns}
        data={[defaultPlayer]}
        caption="Loading Test"
        renderData={renderData}
        action={jest.fn()}
        actionText="Build"
        isLoading={true}
      />,
    );
    expect(screen.getByRole("button", { name: "Build" })).toBeDisabled();
  });
});

describe("AdvancedDataTable - unaffordable rows", () => {
  const columns: AdvancedTableColumn[] = [
    { label: "Name", accessor: "buildingName" },
    { label: "Description", accessor: "buildingDescription" },
    { label: "Cost", accessor: "buildingCost" },
    { label: "Action", accessor: "", type: "button" },
  ];

  const renderTable = (player = defaultPlayer) =>
    render(
      <AdvancedDataTable
        columns={columns}
        data={[player]}
        caption="Buildings"
        renderData={[createBuildingFixture()]}
        action={jest.fn()}
        actionText="Build"
      />,
    );

  it("dims the text but keeps the cost and action at full strength", () => {
    const { container } = renderTable(
      createMockPaPlayer({ crystal: 0, metal: 0 }),
    );
    const [name, description, cost, action] = Array.from(
      container.querySelectorAll("tbody td"),
    );
    // The name cell holds the mobile cost, so only its name text is dimmed
    expect(name).not.toHaveClass("opacity-60");
    expect(screen.getByText("Test Building").parentElement).toHaveClass(
      "opacity-60",
    );
    expect(description).toHaveClass("opacity-60");
    expect(cost).not.toHaveClass("opacity-60");
    expect(action).not.toHaveClass("opacity-60");
  });

  it("does not dim rows the player can afford", () => {
    const { container } = renderTable();
    expect(container.querySelector(".opacity-60")).not.toBeInTheDocument();
  });

  it("does not dim rows already built or in progress", () => {
    const { container } = render(
      <AdvancedDataTable
        columns={columns}
        data={[createMockPaPlayer({ crystal: 0, metal: 0, c_crystal: 1 })]}
        caption="Buildings"
        renderData={[createBuildingFixture({ needsFieldName: 1 })]}
        action={jest.fn()}
        actionText="Build"
      />,
    );
    expect(container.querySelector(".opacity-60")).not.toBeInTheDocument();
  });
});

describe("AdvancedDataTable - responsive build table", () => {
  const buildingColumns: AdvancedTableColumn[] = [
    { label: "Name", accessor: "buildingName" },
    { label: "Description", accessor: "buildingDescription" },
    { label: "ETA", accessor: "buildingETA" },
    { label: "Cost", accessor: "buildingCost" },
    { label: "Amount", accessor: "ui_roids", type: "inputNumber" },
  ];

  it("renders an amount input limited to what the player can afford", () => {
    render(
      <AdvancedDataTable
        columns={buildingColumns}
        data={[defaultPlayer]}
        caption="Houses"
        renderData={[
          createBuildingFixture({
            buildingName: "Houses",
            buildingCostCrystal: 500,
            buildingCostTitanium: 0,
          }),
        ]}
      />,
    );
    // 5,000 credits / 500 per house
    expect(screen.getByRole("spinbutton")).toHaveAttribute("max", "10");
    expect(screen.getByRole("button", { name: "Max" })).toBeInTheDocument();
  });

  it("hides secondary columns on small screens", () => {
    render(
      <AdvancedDataTable
        columns={buildingColumns}
        data={[defaultPlayer]}
        caption="Buildings"
        renderData={[createBuildingFixture()]}
      />,
    );
    const header = (name: string) =>
      screen.getByRole("columnheader", { name }).className;
    expect(header("Description")).toContain("hidden lg:table-cell");
    expect(header("ETA")).toContain("hidden md:table-cell");
    expect(header("Cost")).toContain("hidden sm:table-cell");
    expect(header("Name")).not.toContain("hidden");
  });

  it("uses a fixed layout from lg so columns don't shift between build pages", () => {
    const { container } = render(
      <AdvancedDataTable
        columns={[
          { label: "Name", accessor: "buildingName" },
          { label: "Description", accessor: "buildingDescription" },
          { label: "ETA", accessor: "buildingETA" },
          { label: "Cost", accessor: "buildingCost" },
          { label: "Action", accessor: "", type: "button" },
        ]}
        data={[defaultPlayer]}
        caption="Construction"
        renderData={[createBuildingFixture()]}
      />,
    );
    expect(container.querySelector("table")).toHaveClass("lg:table-fixed");
    const header = (name: string) =>
      screen.getByRole("columnheader", { name }).className;
    expect(header("Name")).toContain("lg:w-48");
    expect(header("ETA")).toContain("lg:w-24");
    expect(header("Cost")).toContain("lg:w-40");
    expect(header("Action")).toContain("lg:w-40");
    // The description takes the remaining space
    expect(header("Description")).not.toMatch(/\bw-/);
  });

  it("waits until xl for a fixed layout when the table has an amount input", () => {
    const { container } = render(
      <AdvancedDataTable
        columns={buildingColumns}
        data={[defaultPlayer]}
        caption="Houses"
        renderData={[createBuildingFixture()]}
      />,
    );
    expect(container.querySelector("table")).toHaveClass("xl:table-fixed");
    expect(container.querySelector("table")).not.toHaveClass("lg:table-fixed");
    expect(
      screen.getByRole("columnheader", { name: "Amount" }).className,
    ).toContain("xl:w-48");
  });

  it("keeps the auto layout for tables without a description", () => {
    const { container } = render(
      <AdvancedDataTable
        columns={[
          { label: "Name", accessor: "nick" },
          { label: "Actions", accessor: "", type: "button" },
        ]}
        data={[defaultPlayer]}
        caption="Ranking"
      />,
    );
    expect(container.querySelector("table")?.className).not.toContain(
      "table-fixed",
    );
    expect(
      screen.getByRole("columnheader", { name: "Name" }).className,
    ).not.toMatch(/\bw-/);
    expect(
      screen.getByRole("columnheader", { name: "Actions" }).className,
    ).toContain("lg:w-40");
  });

  it("hides columns marked hideOnMobile below 768px", () => {
    render(
      <AdvancedDataTable
        columns={[
          { label: "Name", accessor: "nick" },
          { label: "Score", accessor: "score", hideOnMobile: true },
        ]}
        data={[defaultPlayer]}
        caption="Ranking"
      />,
    );
    expect(
      screen.getByRole("columnheader", { name: "Score" }).className,
    ).toContain("hidden md:table-cell");
  });
});

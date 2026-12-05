import { render, screen, within } from "@testing-library/react";

import AdvancedDataTable, {
  type AdvancedTableColumn,
} from "@/components/ui/tables/AdvancedDataTable/AdvancedDataTable";
import { type Building } from "@/components/features/Construct/types/types";
import { type PaPlayerBase } from "@/types/player";
import { createMockPaPlayer } from "@/test-utils/players";

vi.mock("@/components/ui/notifications/ToastComponent", () => ({
  ToastComponent: vi.fn(),
}));

const player = createMockPaPlayer({ crystal: 5000, metal: 3000 });

describe("AdvancedDataTable - player tables", () => {
  const columns: AdvancedTableColumn[] = [
    { label: "Rank", accessor: "rank", align: "right" },
    { label: "Player", accessor: "nick", primary: true },
    { label: "Amount", accessor: "", type: "inputNumber" },
    { label: "Actions", accessor: "", type: "button" },
  ];

  it("right-aligns columns, uses the marked primary column and highlights rows", () => {
    const rows = [
      createMockPaPlayer({ id: 1, nick: "Me", rank: 1 }),
      createMockPaPlayer({ id: 2, nick: "Other", rank: 2 }),
    ];
    const { container } = render(
      <AdvancedDataTable
        columns={columns}
        data={rows}
        caption="Ranking"
        action={vi.fn()}
        actionText="Go"
        highlightRow={(row) => (row as PaPlayerBase).nick === "Me"}
      />,
    );
    expect(screen.getByRole("columnheader", { name: "Rank" })).toHaveClass(
      "text-right",
    );
    const [mine, theirs] = container.querySelectorAll("tbody tr");
    expect(mine).toHaveAttribute("aria-current", "true");
    expect(mine).toHaveClass("bg-accent/10");
    expect(theirs).not.toHaveAttribute("aria-current");
    // Cells: rank right-aligned, the marked "Player" column is the bold primary cell
    const cells = within(mine as HTMLElement).getAllByRole("cell");
    expect(cells[0]).toHaveClass("text-right");
    expect(cells[1]).toHaveClass("font-semibold");
    // Player rows are not buildings: the amount input has no Max and falls back to the label
    expect(
      within(mine as HTMLElement).getByRole("spinbutton", {
        name: "Amount of Amount",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Max" })).toBeNull();
    // ...and the action button needs a building, so it renders nothing
    expect(screen.queryByRole("button", { name: "Go" })).toBeNull();
  });

  it("keys rows without an id by their index", () => {
    const anonymous = [
      { nick: "A" },
      { nick: "B" },
    ] as unknown as PaPlayerBase[];
    const { container } = render(
      <AdvancedDataTable
        columns={[{ label: "Player", accessor: "nick" }]}
        data={anonymous}
        caption="Anonymous"
      />,
    );
    expect(container.querySelectorAll("tbody tr")).toHaveLength(2);
    expect(screen.getByText("B")).toBeInTheDocument();
  });

  it("renders an empty body when there is no data", () => {
    const { container } = render(
      <AdvancedDataTable
        columns={[{ label: "Player", accessor: "nick" }]}
        data={undefined as unknown as PaPlayerBase[]}
        caption="Empty"
      />,
    );
    expect(container.querySelector("tbody")).toBeEmptyDOMElement();
  });
});

describe("AdvancedDataTable - fixed build layout", () => {
  const building: Building = {
    buildingId: 1,
    buildingName: "Farm",
    buildingDescription: "Grows food",
    buildingFieldName: "c_crystal",
    buildingETA: 3,
    buildingCost: "100 credits",
    buildingCostCrystal: 100,
    buildingCostTitanium: 0,
    needsFieldName: 0,
    hasInputField: undefined,
  };

  it("gives function-accessor columns no fixed width", () => {
    render(
      <AdvancedDataTable
        columns={[
          { label: "Name", accessor: "buildingName" },
          { label: "Description", accessor: "buildingDescription" },
          {
            label: "Custom",
            accessor: (row) => <span>custom-{String(row.buildingName)}</span>,
          },
        ]}
        data={[player]}
        renderData={[building]}
        caption="Construct"
      />,
    );
    expect(screen.getByText("custom-Farm")).toBeInTheDocument();
    const custom = screen.getByRole("columnheader", { name: "Custom" });
    expect(custom.className).not.toMatch(/lg:w-/);
    expect(screen.getByRole("columnheader", { name: "Name" })).toHaveClass(
      "lg:w-48",
    );
  });
});

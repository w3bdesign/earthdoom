import type React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";

import Transfer, {
  transferError,
} from "@/components/features/Military/Transfer";
import { ToastComponent } from "@/components/ui";
import { createMockPaPlayer } from "@/test-utils/players";
import type { PaPlayer } from "@/types/player";

const mockTransfer = vi.fn();
const mockInvalidatePlayer = vi.fn().mockResolvedValue(undefined);
let capturedOpts:
  | {
      onSuccess: () => Promise<void>;
      onError: (error: { message: string; data?: { code?: string } }) => void;
    }
  | undefined;
let mockIsPending = false;

vi.mock("@/utils/api", () => ({
  api: {
    useUtils: () => ({
      paUsers: {
        getPlayerByNick: {
          invalidate: (...args: unknown[]) => mockInvalidatePlayer(...args),
        },
      },
    }),
    paMilitary: {
      transferUnits: {
        useMutation: (opts: typeof capturedOpts) => {
          capturedOpts = opts;
          return { mutate: mockTransfer, isPending: mockIsPending };
        },
      },
    },
  },
}));

vi.mock("@/components/ui", () => ({
  Button: ({
    children,
    extraClasses: _extraClasses,
    variant: _variant,
    ...props
  }: React.ComponentProps<"button"> & {
    extraClasses?: string;
    variant?: string;
  }) => (
    <button type="button" {...props}>
      {children}
    </button>
  ),
  ToastComponent: vi.fn(),
}));

const player = createMockPaPlayer({
  wraiths: 10,
  wraiths_base: 4,
  astropods: 3,
  war: 0,
  def: 0,
}) as PaPlayer;

const amountInput = () => screen.getByRole("spinbutton", { name: /amount/i });
const unitSelect = () => screen.getByRole("combobox", { name: /unit/i });
const submit = () =>
  fireEvent.click(screen.getByRole("button", { name: "Transfer" }));

describe("Transfer", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsPending = false;
  });

  it("is hidden when the player owns no ships", () => {
    const { container } = render(
      <Transfer paPlayer={createMockPaPlayer() as PaPlayer} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("shows where each ship type is", () => {
    render(<Transfer paPlayer={player} />);
    expect(
      screen.getByRole("heading", { name: /transfer units/i }),
    ).toHaveTextContent("13 in squad · 4 in base");
    const row = screen.getByRole("row", { name: /wraiths/i });
    expect(
      within(row)
        .getAllByRole("cell")
        .map((c) => c.textContent),
    ).toEqual(["10", "4"]);
  });

  it("moves squad ships to base by default", () => {
    render(<Transfer paPlayer={player} />);
    expect(screen.getByRole("radio", { name: /to base/i })).toBeChecked();
    fireEvent.change(unitSelect(), { target: { value: "wraiths" } });
    fireEvent.change(amountInput(), { target: { value: "6" } });
    submit();
    expect(mockTransfer).toHaveBeenCalledWith({
      unit: "wraiths",
      amount: 6,
      direction: "toBase",
    });
  });

  it("Max fills what is available in the source location", () => {
    render(<Transfer paPlayer={player} />);
    fireEvent.change(unitSelect(), { target: { value: "wraiths" } });
    fireEvent.click(screen.getByRole("button", { name: "Max" }));
    expect(amountInput()).toHaveValue(10);

    fireEvent.click(screen.getByRole("radio", { name: /to squad/i }));
    expect(screen.getByText("4 available in base")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Max" }));
    expect(amountInput()).toHaveValue(4);
    submit();
    expect(mockTransfer).toHaveBeenCalledWith({
      unit: "wraiths",
      amount: 4,
      direction: "toSquad",
    });
  });

  it("disables Max when nothing is available", () => {
    render(<Transfer paPlayer={player} />);
    fireEvent.click(screen.getByRole("radio", { name: /to squad/i }));
    // Astropods are all in the squad
    expect(screen.getByRole("button", { name: "Max" })).toBeDisabled();
  });

  it("refuses to move more than the player has", () => {
    render(<Transfer paPlayer={player} />);
    fireEvent.change(unitSelect(), { target: { value: "wraiths" } });
    fireEvent.change(amountInput(), { target: { value: "11" } });
    submit();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "You only have 10 Wraiths in your squad",
    );
    expect(mockTransfer).not.toHaveBeenCalled();
  });

  it("asks for an amount and clears the error on change", () => {
    render(<Transfer paPlayer={player} />);
    submit();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter how many units to transfer",
    );
    fireEvent.change(amountInput(), { target: { value: "1" } });
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("falls back to the raw field name for an unknown unit", () => {
    render(<Transfer paPlayer={player} />);
    // A value with no matching <option> leaves the select empty
    fireEvent.change(unitSelect(), { target: { value: "bogus" } });
    submit();
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("locks the form while the fleet is away", () => {
    render(<Transfer paPlayer={{ ...player, war: 2 } as PaPlayer} />);
    expect(
      screen.getByText(/can not be transferred while your fleet is away/i),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Transfer" })).toBeDisabled();
    fireEvent.submit(amountInput().closest("form")!);
    expect(mockTransfer).not.toHaveBeenCalled();
  });

  it("disables submit while a transfer is in flight", () => {
    mockIsPending = true;
    render(<Transfer paPlayer={player} />);
    expect(screen.getByRole("button", { name: "Transfer" })).toBeDisabled();
  });

  it("refreshes the player and clears the amount on success", async () => {
    render(<Transfer paPlayer={player} />);
    fireEvent.change(amountInput(), { target: { value: "2" } });
    await act(async () => {
      await capturedOpts?.onSuccess();
    });
    expect(mockInvalidatePlayer).toHaveBeenCalled();
    expect(amountInput()).toHaveValue(null);
    expect(ToastComponent).toHaveBeenCalledWith({
      message: "Units transferred",
      type: "success",
    });
  });

  it("shows the server's reason for a rejected transfer", () => {
    render(<Transfer paPlayer={player} />);
    capturedOpts?.onError({
      message: "Not enough units",
      data: { code: "BAD_REQUEST" },
    });
    expect(ToastComponent).toHaveBeenCalledWith({
      message: "Not enough units",
      type: "error",
    });
    capturedOpts?.onError({ message: "boom", data: { code: "INTERNAL" } });
    expect(ToastComponent).toHaveBeenLastCalledWith({
      message: "Error ...",
      type: "error",
    });
  });
});

describe("transferError", () => {
  it.each(["", "  ", "0", "-3", "1.5", "abc"])(
    "rejects the amount %p",
    (raw) => {
      expect(transferError(raw, 10, "Wraiths", "toBase")).toBe(
        "Enter how many units to transfer",
      );
    },
  );

  it("names the source location when the amount is too large", () => {
    expect(transferError("5", 4, "Wraiths", "toSquad")).toBe(
      "You only have 4 Wraiths in your base",
    );
  });

  it("accepts an amount up to what is available", () => {
    expect(transferError("4", 4, "Wraiths", "toSquad")).toBeNull();
  });
});

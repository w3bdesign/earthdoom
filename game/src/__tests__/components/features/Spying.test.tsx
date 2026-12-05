import { act, fireEvent, render, screen } from "@testing-library/react";

import InfiltrationReport from "@/components/features/Spying/InfiltrationReport";
import SpyingTable from "@/components/features/Spying/SpyingTable";
import { type ScanReport } from "@/server/api/routers/paSpying";
import { createMockPaPlayer } from "@/test-utils/players";
import { type PaPlayer } from "@/types/player";

const h = vi.hoisted(() => {
  const state = {
    opts: {} as Record<string, (...args: unknown[]) => unknown>,
    mutate: vi.fn(),
    pending: false,
    isLoaded: true,
    invalidate: vi.fn().mockResolvedValue(undefined),
    toast: vi.fn(),
  };
  return state;
});

vi.mock("@clerk/nextjs", () => ({
  useUser: () => ({ isLoaded: h.isLoaded }),
}));

vi.mock("@/utils/api", () => ({
  api: {
    useUtils: () => ({
      paUsers: { getPlayerByNick: { invalidate: h.invalidate } },
    }),
    paSpying: {
      spyingInitiate: {
        useMutation: (opts: typeof h.opts) => {
          h.opts = opts;
          return { mutate: h.mutate, isPending: h.pending };
        },
      },
    },
  },
}));

vi.mock("@/components/ui", () => ({
  Button: ({ children, ...props }: React.ComponentProps<"button">) => (
    <button {...props}>{children}</button>
  ),
  ToastComponent: (...args: unknown[]) => h.toast(...args),
}));

const player = (overrides: Partial<PaPlayer> = {}) =>
  createMockPaPlayer({ id: 5, crystal: 2000, ...overrides }) as never;

beforeEach(() => {
  vi.clearAllMocks();
  h.pending = false;
  h.isLoaded = true;
});

describe("SpyingTable", () => {
  it("shows a loading row until Clerk is ready", () => {
    h.isLoaded = false;
    render(<SpyingTable paPlayer={player()} />);
    expect(screen.getByText("Loading user data...")).toBeInTheDocument();
  });

  it("defaults the amount to what the player can afford and spies", () => {
    render(<SpyingTable paPlayer={player()} />);
    const input = screen.getByRole("spinbutton", { name: "Amount" });
    expect(input).toHaveValue(4);
    fireEvent.click(screen.getByRole("button", { name: "Spy" }));
    expect(h.mutate).toHaveBeenCalledWith({
      buildingFieldName: "ui_roids",
      unitAmount: 4,
    });
  });

  it("rejects a zero amount", () => {
    render(<SpyingTable paPlayer={player()} />);
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Spy" }));
    expect(h.toast).toHaveBeenCalledWith({
      message: "You need to enter a quantity more than 0",
      type: "error",
    });
    expect(h.mutate).not.toHaveBeenCalled();
  });

  it("rejects an amount the player can't afford", () => {
    render(<SpyingTable paPlayer={player()} />);
    fireEvent.change(screen.getByRole("spinbutton"), {
      target: { value: "100" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Spy" }));
    expect(h.toast).toHaveBeenCalledWith({
      message: "You can not afford this",
      type: "error",
    });
    expect(h.mutate).not.toHaveBeenCalled();
  });

  it("does nothing without a player id", () => {
    render(<SpyingTable paPlayer={player({ id: 0 })} />);
    fireEvent.click(screen.getByRole("button", { name: "Spy" }));
    expect(h.mutate).not.toHaveBeenCalled();
    expect(h.toast).not.toHaveBeenCalled();
  });

  it("shows progress while the scout runs", () => {
    h.pending = true;
    render(<SpyingTable paPlayer={player()} />);
    expect(screen.getAllByText("Starting ...")).toHaveLength(2);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("toasts and refreshes the player on success, toasts on error", async () => {
    render(<SpyingTable paPlayer={player()} />);
    await act(async () => {
      await h.opts.onSuccess!();
    });
    expect(h.toast).toHaveBeenCalledWith({
      message: "Spying complete",
      type: "success",
    });
    expect(h.invalidate).toHaveBeenCalled();
    h.opts.onError!();
    expect(h.toast).toHaveBeenCalledWith({
      message: "Database error",
      type: "error",
    });
  });
});

describe("InfiltrationReport", () => {
  const target = { id: 9, nick: "Rival" };

  it.each([
    [true, "ON"],
    [false, "OFF"],
  ])("renders a basic report (sleep %s)", (sleep, label) => {
    const report = {
      type: "basic",
      target,
      basic: {
        score: 1000,
        metal: 1,
        crystal: 2,
        asteroid_metal: 3,
        civilians: 4,
        asteroid_crystal: 5,
        ui_roids: 6,
        sleep,
        bdu: 7,
        units: 8,
      },
    } as unknown as ScanReport;
    render(<InfiltrationReport report={report} />);
    expect(
      screen.getByText("Basic infiltration report on Rival"),
    ).toBeInTheDocument();
    expect(screen.getByText("#9")).toBeInTheDocument();
    expect(screen.getByText("Sleep").nextSibling).toHaveTextContent(label);
  });

  it("renders a unit report", () => {
    const report = {
      type: "unit",
      target,
      units: {
        infinitys: 1,
        wraiths: 2,
        warfrigs: 3,
        destroyers: 4,
        cobras: 5,
        astropods: 6,
        scorpions: 7,
      },
    } as ScanReport;
    render(<InfiltrationReport report={report} />);
    expect(
      screen.getByText("Unit infiltration report on Rival"),
    ).toBeInTheDocument();
    expect(screen.getByText("Ares").nextSibling).toHaveTextContent("7");
  });

  it("renders a BDU report", () => {
    const report = {
      type: "bdu",
      target,
      bdu: { rcannons: 1, avengers: 2, lstalkers: 3 },
    } as ScanReport;
    render(<InfiltrationReport report={report} />);
    expect(
      screen.getByText("BDU infiltration report on Rival"),
    ).toBeInTheDocument();
    expect(screen.getByText("Lucius").nextSibling).toHaveTextContent("3");
  });
});

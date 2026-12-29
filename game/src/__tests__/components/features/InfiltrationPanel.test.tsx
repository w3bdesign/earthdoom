import type React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";

import InfiltrationPanel from "@/components/features/Spying/InfiltrationPanel";
import { createMockPaPlayer } from "@/test-utils/players";
import type { PaPlayer } from "@/types/player";
import type { ScanReport } from "@/server/api/routers/paSpying";
import { ToastComponent } from "@/components/ui";

const mockScan = vi.fn();
const mockInvalidatePlayer = vi.fn().mockResolvedValue(undefined);
let capturedOnSuccess: ((report: ScanReport) => Promise<void>) | undefined;
let mockScanState: { isPending: boolean; variables?: { scanType: string } } = {
  isPending: false,
};
let capturedOnError:
  ((error: { message: string; data?: { code: string } }) => void) | undefined;

vi.mock("@/utils/api", () => ({
  api: {
    useUtils: () => ({
      paUsers: {
        getPlayerByNick: {
          invalidate: (...args: unknown[]) => mockInvalidatePlayer(...args),
        },
      },
    }),
    paSpying: {
      spyingScan: {
        useMutation: (opts: {
          onSuccess: typeof capturedOnSuccess;
          onError: typeof capturedOnError;
        }) => {
          capturedOnSuccess = opts.onSuccess;
          capturedOnError = opts.onError;
          return { mutate: mockScan, ...mockScanState };
        },
      },
    },
  },
}));

vi.mock("@/components/ui", () => ({
  Button: ({ children, ...props }: React.ComponentProps<"button">) => (
    <button {...props}>{children}</button>
  ),
  ToastComponent: vi.fn(),
}));

const makePlayer = (overrides = {}) =>
  createMockPaPlayer({
    id: 1,
    nick: "Me",
    energy: 10_000,
    r_uscan: 0,
    r_oscan: 0,
    ...overrides,
  }) as unknown as PaPlayer;

const scanButton = (name: string) =>
  screen.queryByRole("button", { name: `Scan with ${name}` });

describe("InfiltrationPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockScanState = { isPending: false };
  });

  it("scans the typed nick when the form is submitted", () => {
    render(<InfiltrationPanel paPlayer={makePlayer()} />);
    fireEvent.change(screen.getByLabelText("Target nick"), {
      target: { value: "  typed  " },
    });
    fireEvent.submit(screen.getByLabelText("Target nick").closest("form")!);
    expect(mockScan).toHaveBeenCalledWith({
      scanType: "basic",
      targetNick: "typed",
    });
  });

  it("marks only the running scan while one is pending", () => {
    mockScanState = { isPending: true, variables: { scanType: "unit" } };
    render(<InfiltrationPanel paPlayer={makePlayer({ r_uscan: 1 })} />);
    expect(scanButton("unit infiltration")).toHaveTextContent("Scanning ...");
    expect(scanButton("basic infiltration")).toHaveTextContent("Scan");
    expect(scanButton("basic infiltration")).toBeDisabled();
  });

  it("shows a generic message for unexpected errors", () => {
    render(<InfiltrationPanel paPlayer={makePlayer()} />);
    capturedOnError?.({ message: "boom", data: { code: "INTERNAL" } });
    expect(ToastComponent).toHaveBeenCalledWith({
      message: "Error ...",
      type: "error",
    });
  });

  it("hides unit and BDU infiltration until their research is done", () => {
    render(<InfiltrationPanel paPlayer={makePlayer()} />);
    expect(scanButton("basic infiltration")).toBeInTheDocument();
    expect(scanButton("unit infiltration")).toBeNull();
    expect(scanButton("bdu infiltration")).toBeNull();
  });

  it("shows unit and BDU infiltration once researched", () => {
    render(
      <InfiltrationPanel paPlayer={makePlayer({ r_uscan: 1, r_oscan: 1 })} />,
    );
    expect(scanButton("unit infiltration")).toBeInTheDocument();
    expect(scanButton("bdu infiltration")).toBeInTheDocument();
  });

  it("pre-fills the target and sends the chosen scan", () => {
    render(
      <InfiltrationPanel
        paPlayer={makePlayer({ r_uscan: 1 })}
        initialTarget="rival"
      />,
    );
    expect(screen.getByLabelText("Target nick")).toHaveValue("rival");
    fireEvent.click(scanButton("unit infiltration")!);
    expect(mockScan).toHaveBeenCalledWith({
      scanType: "unit",
      targetNick: "rival",
    });
  });

  it("does not scan without a nick or without enough energy", () => {
    const { rerender } = render(<InfiltrationPanel paPlayer={makePlayer()} />);
    fireEvent.click(scanButton("basic infiltration")!);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter the nick of the player to spy on",
    );
    expect(screen.getByLabelText("Target nick")).toBeInvalid();
    fireEvent.change(screen.getByLabelText("Target nick"), {
      target: { value: "r" },
    });
    expect(screen.queryByRole("alert")).toBeNull();

    rerender(
      <InfiltrationPanel
        key="low"
        paPlayer={makePlayer({ energy: 999 })}
        initialTarget="rival"
      />,
    );
    fireEvent.click(scanButton("basic infiltration")!);
    expect(screen.getByRole("alert")).toHaveTextContent("Not enough energy");
    expect(mockScan).not.toHaveBeenCalled();
  });

  it("shows the report and refreshes the player after a scan", async () => {
    render(<InfiltrationPanel paPlayer={makePlayer()} initialTarget="rival" />);
    await act(async () => {
      await capturedOnSuccess?.({
        type: "bdu",
        target: { id: 2, nick: "rival" },
        bdu: { rcannons: 1, avengers: 2, lstalkers: 3 },
      });
    });
    expect(
      screen.getByText("BDU infiltration report on rival"),
    ).toBeInTheDocument();
    expect(screen.getByText("Reaper")).toBeInTheDocument();
    expect(screen.getByText("Lucius").nextSibling).toHaveTextContent("3");
    expect(mockInvalidatePlayer).toHaveBeenCalled();
  });

  it("shows the server's message for a known error", () => {
    render(<InfiltrationPanel paPlayer={makePlayer()} />);
    capturedOnError?.({
      message: "No such player",
      data: { code: "NOT_FOUND" },
    });
    expect(ToastComponent).toHaveBeenCalledWith({
      message: "No such player",
      type: "error",
    });
  });
});

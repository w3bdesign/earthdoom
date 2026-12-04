import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";

import InfiltrationPanel from "@/components/features/Spying/InfiltrationPanel";
import { createMockPaPlayer } from "@/test-utils/players";
import type { PaPlayer } from "@/types/player";
import type { ScanReport } from "@/server/api/routers/paSpying";

const mockScan = jest.fn();
const mockInvalidatePlayer = jest.fn().mockResolvedValue(undefined);
let capturedOnSuccess: ((report: ScanReport) => Promise<void>) | undefined;
let capturedOnError:
  ((error: { message: string; data?: { code: string } }) => void) | undefined;

jest.mock("@/utils/api", () => ({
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
          return { mutate: mockScan, isPending: false, variables: undefined };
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
  beforeEach(() => jest.clearAllMocks());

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
    const { ToastComponent } = jest.requireMock("@/components/ui");
    const { rerender } = render(<InfiltrationPanel paPlayer={makePlayer()} />);
    fireEvent.click(scanButton("basic infiltration")!);
    expect(ToastComponent).toHaveBeenLastCalledWith({
      message: "Enter the nick of the player to spy on",
      type: "error",
    });

    rerender(
      <InfiltrationPanel
        key="low"
        paPlayer={makePlayer({ energy: 999 })}
        initialTarget="rival"
      />,
    );
    fireEvent.click(scanButton("basic infiltration")!);
    expect(ToastComponent).toHaveBeenLastCalledWith({
      message: "Not enough energy",
      type: "error",
    });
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
    const { ToastComponent } = jest.requireMock("@/components/ui");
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

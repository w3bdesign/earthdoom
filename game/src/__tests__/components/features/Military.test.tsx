import type React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";

import { ToastComponent } from "@/components/ui";
import Military from "@/components/features/Military/Military";
import { createMockPaPlayer } from "@/test-utils/players";
import type { PaPlayer } from "@/types/player";

const mockLookup = vi.fn();
const mockAddNews = vi.fn();
const mockInvalidatePlayer = vi.fn().mockResolvedValue(undefined);
let capturedMilitaryOnSuccess: (() => Promise<void>) | undefined;
const mockSendFleet = vi.fn();
const mockRetreat = vi.fn();
let capturedMilitaryOnError:
  ((error: { message: string; data?: { code?: string } }) => void) | undefined;
let capturedRetreat:
  { onSuccess: () => Promise<void>; onError: () => void } | undefined;

vi.mock("@/utils/api", () => ({
  api: {
    useUtils: () => ({
      paUsers: {
        getPlayerByNick: {
          invalidate: (...args: unknown[]) => mockInvalidatePlayer(...args),
        },
      },
    }),
    // Kept only to prove the component no longer uses them
    paNews: {
      addNews: { useMutation: () => ({ mutate: mockAddNews }) },
    },
    paUsers: {
      getPlayerByNick: {
        useQuery: (...args: unknown[]) => mockLookup(...args),
      },
    },
    paMilitary: {
      militaryAction: {
        useMutation: (opts: {
          onSuccess: typeof capturedMilitaryOnSuccess;
          onError: typeof capturedMilitaryOnError;
        }) => {
          capturedMilitaryOnSuccess = opts.onSuccess;
          capturedMilitaryOnError = opts.onError;
          return { mutate: mockSendFleet, isPending: false };
        },
      },
      retreatTroops: {
        useMutation: (opts: typeof capturedRetreat) => {
          capturedRetreat = opts;
          return { mutate: mockRetreat, isPending: false };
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

const player = createMockPaPlayer({
  id: 7,
  nick: "Me",
  astropods: 5,
  energy: 100000,
  war: 0,
  def: 0,
}) as unknown as PaPlayer;

describe("Military", () => {
  beforeEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    mockLookup.mockReturnValue({ data: undefined });
  });

  it("pre-fills target and mode from the URL (Ranking → Defend)", () => {
    render(
      <Military paPlayer={player} initialTarget="Rival" initialMode="defend" />,
    );
    expect(screen.getByRole("textbox", { name: /target/i })).toHaveValue(
      "Rival",
    );
    expect(screen.getByRole("radio", { name: /defend/i })).toBeChecked();
  });

  it("defaults to an empty attack form", () => {
    render(<Military paPlayer={player} />);
    expect(screen.getByRole("textbox", { name: /target/i })).toHaveValue("");
    expect(screen.getByRole("radio", { name: /attack/i })).toBeChecked();
  });

  it("leaves target lookup and fleet news to the server", async () => {
    render(<Military paPlayer={player} />);
    fireEvent.change(screen.getByRole("textbox", { name: /target/i }), {
      target: { value: "Rival" },
    });

    await act(async () => {
      await capturedMilitaryOnSuccess?.();
    });

    expect(mockLookup).not.toHaveBeenCalled();
    expect(mockAddNews).not.toHaveBeenCalled();
    expect(mockInvalidatePlayer).toHaveBeenCalled();
  });

  describe("sending a fleet", () => {
    const submit = () =>
      fireEvent.click(
        screen.getByRole("button", { name: /launch attack|send defence/i }),
      );
    const typeTarget = (value: string) =>
      fireEvent.change(screen.getByRole("textbox", { name: /target/i }), {
        target: { value },
      });

    it("asks for a target before sending", () => {
      render(<Military paPlayer={player} />);
      submit();
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Enter the nick of the player to attack",
      );
      expect(mockSendFleet).not.toHaveBeenCalled();
    });

    it("clears the error when the target changes", () => {
      render(<Military paPlayer={player} />);
      submit();
      typeTarget("Rival");
      expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    });

    it("shows the energy cost of the whole fleet but lets the server charge it", () => {
      render(<Military paPlayer={player} />);
      // 5 ships × 9 energy
      expect(screen.getByText(/^45 of /)).toBeInTheDocument();
      typeTarget("  Rival ");
      submit();
      expect(mockSendFleet).toHaveBeenCalledWith({
        target: "Rival",
        mode: "attack",
      });
    });

    it("defends for free", () => {
      render(<Military paPlayer={player} initialTarget="Ally" />);
      fireEvent.click(screen.getByRole("radio", { name: /defend/i }));
      expect(screen.getByText("Free")).toBeInTheDocument();
      submit();
      expect(mockSendFleet).toHaveBeenCalledWith({
        target: "Ally",
        mode: "defend",
      });
    });

    it("blocks an attack the player cannot power", () => {
      const poor = { ...player, energy: 20 } as PaPlayer;
      render(<Military paPlayer={poor} initialTarget="Rival" />);
      const button = screen.getByRole("button", { name: /launch attack/i });
      expect(button).toBeDisabled();
      fireEvent.submit(button.closest("form")!);
      expect(screen.getByRole("alert")).toHaveTextContent(
        "You need 25 more energy to attack",
      );
      expect(mockSendFleet).not.toHaveBeenCalled();
    });
  });

  it("points to Production when the player has no ships", () => {
    render(<Military paPlayer={{ ...player, astropods: 0 } as PaPlayer} />);
    expect(
      screen.getByRole("link", { name: /train units in production/i }),
    ).toHaveAttribute("href", "/production");
  });

  it("points to the transfer panel when all ships are in base", () => {
    render(
      <Military
        paPlayer={{ ...player, astropods: 0, astropods_base: 5 } as PaPlayer}
      />,
    );
    expect(screen.getByText(/your squad is empty/i)).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /train units in production/i }),
    ).toBeNull();
  });

  it("only charges energy for ships in the squad", () => {
    render(
      <Military
        paPlayer={{ ...player, astropods: 2, astropods_base: 50 } as PaPlayer}
      />,
    );
    // 2 squad ships × 9 energy; base ships stay home
    expect(screen.getByText(/^18 of /)).toBeInTheDocument();
  });

  it("lets an attacking fleet retreat", () => {
    render(<Military paPlayer={{ ...player, war: 3 } as PaPlayer} />);
    fireEvent.click(screen.getByRole("button", { name: "Retreat" }));
    expect(mockRetreat).toHaveBeenCalledWith();
  });

  it("does not offer a retreat to a defending fleet", () => {
    render(<Military paPlayer={{ ...player, def: 3 } as PaPlayer} />);
    expect(screen.getByText("Fleet away")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retreat" })).toBeNull();
  });

  it("shows the server's reason for a rejected fleet, else a generic error", () => {
    render(<Military paPlayer={player} />);
    capturedMilitaryOnError?.({
      message: "Target is asleep",
      data: { code: "BAD_REQUEST" },
    });
    expect(ToastComponent).toHaveBeenLastCalledWith({
      message: "Target is asleep",
      type: "error",
    });
    capturedMilitaryOnError?.({ message: "boom" });
    expect(ToastComponent).toHaveBeenLastCalledWith({
      message: "Error ...",
      type: "error",
    });
  });

  it("toasts and refreshes after a retreat, and toasts a failed one", async () => {
    render(<Military paPlayer={{ ...player, war: 3 } as PaPlayer} />);
    await act(async () => {
      await capturedRetreat?.onSuccess();
    });
    expect(ToastComponent).toHaveBeenCalledWith({
      message: "Troops are returning",
      type: "success",
    });
    expect(mockInvalidatePlayer).toHaveBeenCalled();
    capturedRetreat?.onError();
    expect(ToastComponent).toHaveBeenLastCalledWith({
      message: "Error ...",
      type: "error",
    });
  });
});

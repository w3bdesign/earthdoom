import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";

import Military from "@/components/features/Military/Military";
import { createMockPaPlayer } from "@/test-utils/players";
import type { PaPlayer } from "@/types/player";

const mockLookup = jest.fn();
let capturedMilitaryOnSuccess:
  | ((data: unknown, variables: { target: string; mode: string }) => Promise<void>)
  | undefined;
const mockAddNews = jest.fn();
const mockFetchPlayer = jest.fn();
const mockGetPlayerData = jest.fn();

jest.mock("@/utils/api", () => ({
  api: {
    useUtils: () => ({
      paNews: { getAllNewsByUserId: { invalidate: jest.fn() } },
      paUsers: {
        getPlayerByNick: {
          invalidate: jest.fn().mockResolvedValue(undefined),
          fetch: (...args: unknown[]) => mockFetchPlayer(...args),
          getData: (...args: unknown[]) => mockGetPlayerData(...args),
        },
      },
    }),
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
        useMutation: (opts: { onSuccess: typeof capturedMilitaryOnSuccess }) => {
          capturedMilitaryOnSuccess = opts.onSuccess;
          return { mutate: jest.fn(), isPending: false };
        },
      },
      retreatTroops: {
        useMutation: () => ({ mutate: jest.fn(), isPending: false }),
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
    jest.useRealTimers();
    jest.clearAllMocks();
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

  it("debounces the target lookup instead of querying on every key", () => {
    jest.useFakeTimers();
    render(<Military paPlayer={player} />);
    const input = screen.getByRole("textbox", { name: /target/i });

    for (const value of ["R", "Ri", "Riv", "Riva", "Rival"]) {
      fireEvent.change(input, { target: { value } });
    }
    const queriedNicks = () =>
      mockLookup.mock.calls.map(([input]) => (input as { nick: string }).nick);
    expect(queriedNicks()).not.toContain("Rival");

    act(() => {
      jest.advanceTimersByTime(300);
    });
    expect(queriedNicks()).toContain("Rival");
    expect(queriedNicks()).not.toContain("Riva");
  });

  it("sends the incoming-fleet news to the player that was actually targeted", async () => {
    mockFetchPlayer.mockResolvedValue({ id: 42, nick: "Rival" });
    render(<Military paPlayer={player} />);

    await act(async () => {
      await capturedMilitaryOnSuccess?.(undefined, {
        target: "Rival",
        mode: "attack",
      });
    });

    expect(mockFetchPlayer).toHaveBeenCalledWith({ nick: "Rival" });
    expect(mockAddNews).toHaveBeenCalledWith(
      expect.objectContaining({ sentTo: 42, header: "Incoming hostile fleet" }),
    );
  });

  it("uses the cached target without a network fetch", async () => {
    mockGetPlayerData.mockReturnValue({ id: 7, nick: "Cached" });
    render(<Military paPlayer={player} />);

    await act(async () => {
      await capturedMilitaryOnSuccess?.(undefined, { target: "Cached", mode: "defend" });
    });

    expect(mockFetchPlayer).not.toHaveBeenCalled();
    expect(mockAddNews).toHaveBeenCalledWith(
      expect.objectContaining({ sentTo: 7, header: "Incoming defending fleet" }),
    );
  });

  it("does not throw (and so does not trigger onError) when the target lookup fails", async () => {
    mockGetPlayerData.mockReturnValue(undefined);
    mockFetchPlayer.mockRejectedValue(new Error("network"));
    render(<Military paPlayer={player} />);

    await expect(
      capturedMilitaryOnSuccess?.(undefined, { target: "Gone", mode: "attack" }),
    ).resolves.toBeUndefined();
    expect(mockAddNews).not.toHaveBeenCalled();
  });
});

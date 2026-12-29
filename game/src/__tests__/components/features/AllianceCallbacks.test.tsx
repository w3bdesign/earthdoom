import { act, fireEvent, render, screen } from "@testing-library/react";

import Alliance from "@/components/features/Alliance/Alliance";
import { type PaUsers } from "@/generated/prisma/browser";
import { createMockPaPlayer } from "@/test-utils/players";

type Opts = Record<string, (...args: unknown[]) => unknown>;

const h = vi.hoisted(() => {
  const state = {
    opts: {} as Record<string, Opts>,
    mutate: {} as Record<string, ReturnType<typeof vi.fn>>,
    pending: "" as string,
    toast: vi.fn(),
    invalidateTags: vi.fn().mockResolvedValue(undefined),
    invalidatePlayer: vi.fn().mockResolvedValue(undefined),
    mutation: (key: string) => ({
      useMutation: (opts: Opts) => {
        state.opts[key] = opts;
        state.mutate[key] ??= vi.fn();
        return { mutate: state.mutate[key], isPending: state.pending === key };
      },
    }),
  };
  return state;
});

vi.mock("@/components/ui/notifications/ToastComponent", () => ({
  ToastComponent: (...args: unknown[]) => h.toast(...args),
}));
vi.mock("@/utils/api", () => ({
  api: {
    useUtils: () => ({
      paTag: { getAll: { invalidate: h.invalidateTags } },
      paUsers: { getPlayerByNick: { invalidate: h.invalidatePlayer } },
    }),
    paTag: {
      createAlliance: h.mutation("createAlliance"),
      resetPassword: h.mutation("resetPassword"),
      joinAlliance: h.mutation("joinAlliance"),
      leaveAlliance: h.mutation("leaveAlliance"),
    },
  },
}));

const player = (tag = "") =>
  createMockPaPlayer({ nick: "Me", tag }) as unknown as PaUsers;
const tagged = [{ id: 1, tag: "ABC", leader: "Me" }];

const errorToast = (message: string) =>
  expect(h.toast).toHaveBeenCalledWith({ message, type: "error" });
const successToast = (message: string) =>
  expect(h.toast).toHaveBeenCalledWith({ message, type: "success" });

beforeEach(() => {
  vi.clearAllMocks();
  h.pending = "";
});

describe("Alliance mutations", () => {
  it("needs a value before creating or joining", () => {
    render(<Alliance paPlayer={player()} paTag={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    fireEvent.click(screen.getByRole("button", { name: "Join" }));
    expect(screen.getByLabelText("Alliance tag")).toBeInvalid();
    expect(screen.getByLabelText("Alliance password")).toBeInvalid();
    expect(h.mutate.createAlliance).not.toHaveBeenCalled();
    expect(h.mutate.joinAlliance).not.toHaveBeenCalled();
  });

  it("shows the created password and refreshes", async () => {
    const { rerender } = render(<Alliance paPlayer={player()} paTag={[]} />);
    await act(async () => {
      await h.opts.createAlliance!.onSuccess!({ password: "secret" });
    });
    successToast("Alliance created");
    expect(h.invalidateTags).toHaveBeenCalled();
    expect(h.invalidatePlayer).toHaveBeenCalled();
    rerender(<Alliance paPlayer={player("ABC")} paTag={tagged} />);
    expect(screen.getByText("secret")).toBeInTheDocument();
  });

  it("reports a taken tag and other create errors", () => {
    render(<Alliance paPlayer={player()} paTag={[]} />);
    h.opts.createAlliance!.onError!({ data: { code: "CONFLICT" } });
    errorToast("Alliance already exists");
    h.opts.createAlliance!.onError!({ data: undefined });
    errorToast("Database error");
  });

  it("resets the leader's password", () => {
    render(<Alliance paPlayer={player("ABC")} paTag={tagged} />);
    fireEvent.click(
      screen.getByRole("button", { name: "Create new password" }),
    );
    expect(h.mutate.resetPassword).toHaveBeenCalled();
    act(() => {
      h.opts.resetPassword!.onSuccess!({ password: "fresh" });
    });
    successToast("New password created");
    expect(screen.getByText("fresh")).toBeInTheDocument();
    h.opts.resetPassword!.onError!();
    errorToast("Could not create a new password");
  });

  it("handles join results and errors", async () => {
    render(<Alliance paPlayer={player()} paTag={[]} />);
    await act(async () => {
      await h.opts.joinAlliance!.onSuccess!("Wrong password");
    });
    errorToast("Wrong password");
    expect(h.invalidatePlayer).not.toHaveBeenCalled();

    await act(async () => {
      await h.opts.joinAlliance!.onSuccess!("Joined");
    });
    successToast("Alliance joined");
    expect(h.invalidatePlayer).toHaveBeenCalled();

    h.opts.joinAlliance!.onError!({
      data: { code: "NOT_FOUND" },
      message: "No such alliance",
    });
    errorToast("No such alliance");
    h.opts.joinAlliance!.onError!({ data: { code: "INTERNAL" }, message: "x" });
    errorToast("Database error");
  });

  it("leaves after confirming", async () => {
    render(<Alliance paPlayer={player("ABC")} paTag={[]} />);
    fireEvent.click(screen.getByRole("button", { name: "Leave alliance" }));
    expect(h.mutate.leaveAlliance).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Leave" }));
    expect(h.mutate.leaveAlliance).toHaveBeenCalled();
    await act(async () => {
      await h.opts.leaveAlliance!.onSuccess!();
    });
    successToast("Alliance left");
    expect(h.invalidatePlayer).toHaveBeenCalled();
    h.opts.leaveAlliance!.onError!();
    errorToast("Database error");
  });

  it("is a plain member after leaving their own alliance for another", async () => {
    const { rerender } = render(
      <Alliance paPlayer={player("ABC")} paTag={tagged} />,
    );
    act(() => {
      h.opts.resetPassword!.onSuccess!({ password: "fresh" });
    });
    await act(async () => {
      await h.opts.leaveAlliance!.onSuccess!();
    });
    // ABC still lists them as its leader
    const tags = [...tagged, { id: 2, tag: "WOLF", leader: "Other" }];
    rerender(<Alliance paPlayer={player("WOLF")} paTag={tags} />);
    expect(screen.getByText("You are a member of WOLF.")).toBeInTheDocument();
    expect(screen.queryByText("fresh")).not.toBeInTheDocument();
    rerender(<Alliance paPlayer={player("ABC")} paTag={tags} />);
    expect(screen.queryByText("fresh")).not.toBeInTheDocument();
  });

  it("does not submit the form natively", () => {
    const { container } = render(<Alliance paPlayer={player()} paTag={[]} />);
    const event = new Event("submit", { bubbles: true, cancelable: true });
    container.querySelector("form")!.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  });

  it.each(["createAlliance", "resetPassword", "joinAlliance", "leaveAlliance"])(
    "disables actions while %s is pending",
    (key) => {
      h.pending = key;
      render(<Alliance paPlayer={player("ABC")} paTag={tagged} />);
      expect(
        screen.getByRole("button", { name: "Leave alliance" }),
      ).toBeDisabled();
    },
  );
});

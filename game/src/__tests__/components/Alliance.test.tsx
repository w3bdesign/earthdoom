import { render, screen, fireEvent, act } from "@testing-library/react";
import Alliance from "../../components/features/Alliance/Alliance";
import { createMockPaPlayer } from "../../test-utils/players";
import type { PaUsers } from "@/generated/prisma/browser";

// Mock the ToastComponent
vi.mock("../../components/ui/notifications/ToastComponent", () => ({
  __esModule: true,
  ToastComponent: vi.fn(),
}));

// Mock the ConfirmationToast
const mockShowConfirmationToast = vi.fn();
vi.mock("../../components/ui/notifications/ConfirmationToast", () => ({
  __esModule: true,
  showConfirmationToast: (props: unknown) => mockShowConfirmationToast(props),
  default: (props: unknown) => mockShowConfirmationToast(props),
}));

// Mock the API
const mockCreateAlliance = vi.fn();
const mockJoinAlliance = vi.fn();
const mockLeaveAlliance = vi.fn();
const mockResetPassword = vi.fn();
/** Latest useMutation options, so tests can fire onSuccess */
type MutationOptions = { onSuccess?: (data: unknown) => unknown };
const mutationOptions: Record<string, MutationOptions | undefined> = {};
const mockInvalidate = vi.fn();
const mockRefetch = vi.fn();

vi.mock("../../utils/api", () => ({
  api: {
    useUtils: () => ({
      paTag: {
        getAll: {
          invalidate: mockInvalidate,
          refetch: mockRefetch,
        },
      },
      paUsers: {
        getPlayerByNick: {
          invalidate: mockInvalidate,
          refetch: mockRefetch,
        },
      },
    }),
    paTag: {
      createAlliance: {
        useMutation: (options: MutationOptions) => (
          (mutationOptions.createAlliance = options),
          {
            mutate: mockCreateAlliance,
            isPending: false,
          }
        ),
      },
      resetPassword: {
        useMutation: (options: MutationOptions) => (
          (mutationOptions.resetPassword = options),
          { mutate: mockResetPassword, isPending: false }
        ),
      },
      joinAlliance: {
        useMutation: () => ({
          mutate: mockJoinAlliance,
          isPending: false,
        }),
      },
      leaveAlliance: {
        useMutation: () => ({
          mutate: mockLeaveAlliance,
          isPending: false,
        }),
      },
    },
  },
}));

describe("Alliance Component", () => {
  const mockPlayer: PaUsers = createMockPaPlayer();
  // The server never sends alliance passwords in the list
  const mockTags = [{ id: 1, tag: "TEST", leader: "testuser" }];

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders alliance creation form when player has no tag", () => {
    const playerWithoutTag = { ...mockPlayer, tag: "" };
    render(<Alliance paPlayer={playerWithoutTag} paTag={mockTags} />);

    expect(screen.getByText("Alliance")).toBeInTheDocument();
    expect(screen.getByText("Create alliance")).toBeInTheDocument();
    expect(screen.getByText("Join alliance")).toBeInTheDocument();
  });

  it("tells the leader the password can't be shown again and offers a new one", () => {
    const playerAsLeader = { ...mockPlayer, tag: "TEST", nick: "testuser" };
    render(<Alliance paPlayer={playerAsLeader} paTag={mockTags} />);

    expect(
      screen.getByRole("heading", { name: "Password" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/can not be shown again/)).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Create new password" }),
    );
    expect(mockResetPassword).toHaveBeenCalledWith();
  });

  it("shows a newly created password to the leader once", () => {
    const playerAsLeader = { ...mockPlayer, tag: "TEST", nick: "testuser" };
    render(<Alliance paPlayer={playerAsLeader} paTag={mockTags} />);

    act(() => {
      void mutationOptions.resetPassword?.onSuccess?.({
        password: "new-secret",
      });
    });
    expect(screen.getByText("new-secret")).toBeInTheDocument();
  });

  it("creates and joins alliances without sending a player id", () => {
    const playerWithoutTag = { ...mockPlayer, tag: "" };
    render(<Alliance paPlayer={playerWithoutTag} paTag={mockTags} />);

    fireEvent.change(screen.getByLabelText("Alliance tag"), {
      target: { value: "ABC" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(mockCreateAlliance).toHaveBeenCalledWith({ tagName: "ABC" });

    fireEvent.change(screen.getByLabelText("Alliance password"), {
      target: { value: "secret" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Join" }));
    expect(mockJoinAlliance).toHaveBeenCalledWith({ tagPassword: "secret" });
  });

  it("does not show password when player is not the leader", () => {
    const playerAsMember = { ...mockPlayer, tag: "TEST", nick: "othername" };
    render(<Alliance paPlayer={playerAsMember} paTag={mockTags} />);

    expect(
      screen.queryByRole("heading", { name: "Password" }),
    ).not.toBeInTheDocument();
  });

  it("hides join alliance form when player is in an alliance", () => {
    const playerWithTag = { ...mockPlayer, tag: "TEST" };
    render(<Alliance paPlayer={playerWithTag} paTag={mockTags} />);

    expect(screen.queryByText("Join alliance")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Leave alliance" }),
    ).toBeInTheDocument();
  });

  it("shows both create and join forms when player has no tag", () => {
    const playerWithoutTag = { ...mockPlayer, tag: "" };
    render(<Alliance paPlayer={playerWithoutTag} paTag={mockTags} />);

    expect(screen.getByText("Create alliance")).toBeInTheDocument();
    expect(screen.getByText("Join alliance")).toBeInTheDocument();
  });

  it("calls showConfirmationToast when leave button is clicked", () => {
    const playerWithTag = { ...mockPlayer, tag: "TEST" };
    render(<Alliance paPlayer={playerWithTag} paTag={mockTags} />);

    const leaveButton = screen.getByRole("button", { name: "Leave alliance" });
    fireEvent.click(leaveButton);

    expect(mockShowConfirmationToast).toHaveBeenCalledWith({
      message: "Are you sure you want to leave your alliance?",
      onConfirm: expect.any(Function),
      confirmText: "Leave",
      cancelText: "Cancel",
    });
  });

  it("displays leader status when player is alliance leader", () => {
    const playerAsLeader = { ...mockPlayer, tag: "TEST", nick: "testuser" };
    render(<Alliance paPlayer={playerAsLeader} paTag={mockTags} />);

    expect(screen.getByText(/leader of TEST/)).toBeInTheDocument();
  });

  it("displays member status when player is not the leader", () => {
    const playerAsMember = { ...mockPlayer, tag: "TEST", nick: "othername" };
    render(<Alliance paPlayer={playerAsMember} paTag={mockTags} />);

    expect(screen.getByText(/member of TEST/)).toBeInTheDocument();
  });

  it("has input fields with correct attributes", () => {
    const playerWithoutTag = { ...mockPlayer, tag: "" };
    render(<Alliance paPlayer={playerWithoutTag} paTag={mockTags} />);

    const createInput = screen.getByLabelText("Alliance tag");
    expect(createInput).toHaveAttribute("pattern", "[A-Za-z]+");
    expect(createInput).toHaveAttribute("title", "Please enter letters only");

    const joinInput = screen.getByLabelText("Alliance password");
    expect(joinInput).toHaveAttribute("pattern", "[A-Za-z]+");
    expect(joinInput).toHaveAttribute("title", "Please enter letters only");
  });
});

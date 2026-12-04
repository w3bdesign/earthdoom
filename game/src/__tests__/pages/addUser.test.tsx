import type { Mock } from "vitest";
import type React from "react";
import { act, render, screen, waitFor } from "@testing-library/react";
import { ToastComponent } from "@/components/ui";
import AddUser from "@/app/(game)/addUser/[[...index]]/page";

interface UseUserReturn {
  user: { id?: string; username?: string | null } | null;
}

interface UseQueryReturn {
  data: { id: number; nick: string } | null | undefined;
  isLoading: boolean;
  isError?: boolean;
  refetch?: Mock;
}

interface UseMutationReturn {
  mutate: Mock;
}

const mockPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: mockPush }),
}));

const mockUseUser = vi.fn<() => UseUserReturn>();
vi.mock("@clerk/nextjs", () => ({
  useUser: () => mockUseUser(),
}));

const mockUseQuery = vi.fn<() => UseQueryReturn>();
const mockMutate = vi.fn();
const mockUseMutation = vi.fn<(arg: unknown) => UseMutationReturn>(() => ({
  mutate: mockMutate,
}));

vi.mock("../../utils/api", () => ({
  api: {
    paUsers: {
      getPlayerByNick: {
        useQuery: (...args: unknown[]) => mockUseQuery(...(args as [])),
      },
      createPlayer: {
        useMutation: (opts: unknown) => mockUseMutation(opts),
      },
    },
  },
}));

vi.mock("../../components/common/Layout", () => ({
  Layout: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="layout">{children}</div>
  ),
}));

vi.mock("../../components/ui", () => ({
  ToastComponent: vi.fn(),
}));

describe("AddUser page", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseQuery.mockReturnValue({ data: null, isLoading: false });
    mockUseMutation.mockReturnValue({ mutate: mockMutate });
  });

  it("renders the layout with create player heading", () => {
    mockUseUser.mockReturnValue({ user: null });

    render(<AddUser />);

    expect(screen.getByTestId("layout")).toBeInTheDocument();
    expect(screen.getByText("Create player")).toBeInTheDocument();
  });

  it('shows "Checking existing player..." when query is loading', () => {
    mockUseUser.mockReturnValue({
      user: { id: "user_123", username: "testuser" },
    });
    mockUseQuery.mockReturnValue({ data: null, isLoading: true });

    render(<AddUser />);

    expect(screen.getByText("Checking existing player...")).toBeInTheDocument();
  });

  it('shows "Creating player..." when query is not loading', () => {
    mockUseUser.mockReturnValue({
      user: { id: "user_123", username: "testuser" },
    });
    mockUseQuery.mockReturnValue({ data: null, isLoading: false });

    render(<AddUser />);

    expect(screen.getByText("Creating player...")).toBeInTheDocument();
  });

  it("does not call mutate when user is not ready", () => {
    mockUseUser.mockReturnValue({ user: null });

    render(<AddUser />);

    expect(mockMutate).not.toHaveBeenCalled();
  });

  it("does not call mutate when user has no username", () => {
    mockUseUser.mockReturnValue({
      user: { id: "user_123", username: null },
    });

    render(<AddUser />);

    expect(mockMutate).not.toHaveBeenCalled();
  });

  it("redirects to home when existing player is found", async () => {
    mockUseUser.mockReturnValue({
      user: { id: "user_123", username: "testuser" },
    });
    mockUseQuery.mockReturnValue({
      data: { id: 1, nick: "testuser" },
      isLoading: false,
    });

    render(<AddUser />);

    await waitFor(() => {
      expect(mockPush).toHaveBeenCalledWith("/");
    });
    expect(mockMutate).not.toHaveBeenCalled();
  });

  it("calls mutate with correct nick when user is ready and no existing player", async () => {
    mockUseUser.mockReturnValue({
      user: { id: "user_123", username: "testuser" },
    });
    mockUseQuery.mockReturnValue({ data: null, isLoading: false });

    render(<AddUser />);

    await waitFor(() => {
      expect(mockMutate).toHaveBeenCalledWith({ nick: "testuser" });
    });
  });

  it("does not create a player when the lookup fails", () => {
    const refetch = vi.fn();
    mockUseUser.mockReturnValue({
      user: { id: "user_123", username: "testuser" },
    });
    mockUseQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      refetch,
    });

    render(<AddUser />);

    expect(mockMutate).not.toHaveBeenCalled();
    expect(
      screen.getByText("Could not load your player, please try again."),
    ).toBeInTheDocument();
    expect(screen.queryByText("Creating player...")).not.toBeInTheDocument();

    act(() => screen.getByRole("button", { name: "Try again" }).click());
    expect(refetch).toHaveBeenCalled();
  });

  it("does not call mutate while query is still loading", () => {
    mockUseUser.mockReturnValue({
      user: { id: "user_123", username: "testuser" },
    });
    mockUseQuery.mockReturnValue({ data: null, isLoading: true });

    render(<AddUser />);

    expect(mockMutate).not.toHaveBeenCalled();
  });

  describe("createPlayer mutation callbacks", () => {
    type Callbacks = {
      onSuccess: () => Promise<void>;
      onError: (e: unknown) => void;
    };
    const callbacks = () => mockUseMutation.mock.calls[0]![0] as Callbacks;

    it("toasts and redirects home after the player is created", async () => {
      vi.useFakeTimers();
      mockUseUser.mockReturnValue({ user: null });
      render(<AddUser />);

      const done = callbacks().onSuccess();
      expect(ToastComponent).toHaveBeenCalledWith({
        message: "Player created",
        type: "success",
      });
      expect(mockPush).not.toHaveBeenCalled();
      await act(async () => {
        vi.advanceTimersByTime(2000);
        await done;
      });
      expect(mockPush).toHaveBeenCalledWith("/");
      vi.useRealTimers();
    });

    it("shows an error toast when creating the player fails", () => {
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      mockUseUser.mockReturnValue({ user: null });
      render(<AddUser />);
      callbacks().onError(new Error("boom"));
      expect(ToastComponent).toHaveBeenCalledWith({
        message: "Error creating player",
        type: "error",
      });
    });
  });

  it("shows an error toast if starting the mutation throws", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mockUseUser.mockReturnValue({ user: { id: "u1", username: "newbie" } });
    mockMutate.mockImplementationOnce(() => {
      throw new Error("sync failure");
    });
    render(<AddUser />);
    await waitFor(() =>
      expect(ToastComponent).toHaveBeenCalledWith({
        message: "Error creating player",
        type: "error",
      }),
    );
  });
});

const toast = vi.hoisted(() => ({
  success: vi.fn(() => "ok-id"),
  error: vi.fn(() => "err-id"),
}));

vi.mock("react-hot-toast", () => ({ toast }));

import { ToastComponent } from "@/components/ui/notifications/ToastComponent";

describe("ToastComponent", () => {
  beforeEach(() => vi.clearAllMocks());

  it("shows an error toast with the extra options", () => {
    expect(
      ToastComponent({ message: "Nope", type: "error", position: "top-left" }),
    ).toBe("err-id");
    expect(toast.error).toHaveBeenCalledWith("Nope", { position: "top-left" });
    expect(toast.success).not.toHaveBeenCalled();
  });

  it("shows a success toast", () => {
    expect(ToastComponent({ message: "Done", type: "success" })).toBe("ok-id");
    expect(toast.success).toHaveBeenCalledWith("Done", {});
  });
});

import { StrictMode } from "react";
import { fireEvent, render, screen } from "@testing-library/react";

import ConfirmDialog from "@/components/ui/ConfirmDialog";

const setup = () => {
  const onConfirm = vi.fn();
  const onClose = vi.fn();
  render(
    <ConfirmDialog
      title="Delete it?"
      message="It can not be undone."
      confirmText="Delete"
      onConfirm={onConfirm}
      onClose={onClose}
    />,
  );
  const dialog = screen.getByRole<HTMLDialogElement>("dialog", {
    name: "Delete it?",
  });
  dialog.getBoundingClientRect = () => new DOMRect(100, 100, 200, 200);
  return { dialog, onConfirm, onClose };
};

/** Press at one point, release at another (jsdom's rect is set to 100–300) */
const drag = (dialog: HTMLElement, from: number, to: number) => {
  fireEvent.pointerDown(dialog, { clientX: from, clientY: from });
  fireEvent.pointerUp(dialog, { clientX: to, clientY: to });
};

describe("ConfirmDialog", () => {
  it("opens as a modal with focus on Cancel", () => {
    const { dialog } = setup();
    expect(dialog.open).toBe(true);
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveFocus();
  });

  it("opens once when effects run twice", () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, "showModal");
    render(
      <StrictMode>
        <ConfirmDialog
          title="Delete it?"
          message="It can not be undone."
          confirmText="Delete"
          onConfirm={vi.fn()}
          onClose={vi.fn()}
        />
      </StrictMode>,
    );
    expect(screen.getByRole<HTMLDialogElement>("dialog").open).toBe(true);
    expect(showModal).toHaveBeenCalledTimes(1);
    showModal.mockRestore();
  });

  it("closes, then confirms", () => {
    const { onConfirm, onClose } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("only closes on Cancel", () => {
    const { onConfirm, onClose } = setup();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("closes on a backdrop press where `closedby` is missing", () => {
    const { dialog, onClose } = setup();
    drag(dialog, 150, 150);
    drag(dialog, 150, 20); // a text selection that ends outside
    drag(dialog, 20, 150);
    expect(onClose).not.toHaveBeenCalled();
    drag(dialog, 20, 20);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("leaves the backdrop to browsers that support `closedby`", () => {
    Object.defineProperty(HTMLDialogElement.prototype, "closedBy", {
      configurable: true,
      value: "any",
    });
    const { dialog, onClose } = setup();
    drag(dialog, 20, 20);
    expect(onClose).not.toHaveBeenCalled();
    delete (HTMLDialogElement.prototype as { closedBy?: string }).closedBy;
  });
});

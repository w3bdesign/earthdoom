import { useEffect, useRef } from "react";

import type { ReactNode, PointerEvent, RefObject } from "react";

interface ModalProps {
  /** Lets the parent close it: `ref.current?.close()` returns focus to the opener */
  ref: RefObject<HTMLDialogElement | null>;
  /** Called after it has closed, however that happened; unmount it here */
  onClose: () => void;
  className?: string;
  children: ReactNode;
  "aria-label"?: string;
  "aria-labelledby"?: string;
}

const isOutside = (event: PointerEvent, dialog: HTMLElement) => {
  const box = dialog.getBoundingClientRect();
  return (
    event.clientX < box.left ||
    event.clientX > box.right ||
    event.clientY < box.top ||
    event.clientY > box.bottom
  );
};

/**
 * A native modal `<dialog>`, open for as long as it is mounted. The browser keeps
 * focus inside, handles Esc and the back gesture, and returns focus on close.
 */
const Modal = ({ ref, onClose, children, ...rest }: ModalProps) => {
  const pressedOutside = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, [ref]);

  // Safari has no `closedby`, so a press and release on the backdrop closes it here.
  // Both must be outside: a text selection may end there.
  const needsFallback = () => !("closedBy" in HTMLDialogElement.prototype);

  return (
    <dialog
      ref={ref}
      closedby="any"
      onClose={onClose}
      onPointerDown={(event) => {
        pressedOutside.current = isOutside(event, event.currentTarget);
      }}
      onPointerUp={(event) => {
        if (
          needsFallback() &&
          pressedOutside.current &&
          isOutside(event, event.currentTarget)
        ) {
          event.currentTarget.close();
        }
      }}
      {...rest}
    >
      {children}
    </dialog>
  );
};

export default Modal;

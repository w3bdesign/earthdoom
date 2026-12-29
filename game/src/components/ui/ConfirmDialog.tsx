import { useEffect, useId, useRef } from "react";

import { Button } from "@/components/common/Button";

import Modal from "./Modal";

interface ConfirmDialogProps {
  title: string;
  message: string;
  confirmText: string;
  onConfirm: () => void;
  /** Called after it has closed, confirmed or not; unmount it here */
  onClose: () => void;
}

/** Asks before something that can't be undone. Focus starts on Cancel. */
const ConfirmDialog = ({
  title,
  message,
  confirmText,
  onConfirm,
  onClose,
}: ConfirmDialogProps) => {
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);

  // Runs after Modal has opened the dialog (child effects run first)
  useEffect(() => {
    actionsRef.current?.querySelector("button")?.focus();
  }, []);

  return (
    <Modal
      ref={dialogRef}
      onClose={onClose}
      aria-labelledby={id}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-lg border border-line-strong bg-panel p-5 text-ink shadow-panel backdrop:bg-black/60"
    >
      <h1 id={id} className="text-lg font-semibold font-stretch-112%">
        {title}
      </h1>
      <p className="mt-2 text-sm text-muted">{message}</p>
      <div ref={actionsRef} className="mt-5 flex justify-end gap-2">
        <Button variant="secondary" onClick={() => dialogRef.current?.close()}>
          Cancel
        </Button>
        <Button
          variant="danger"
          onClick={() => {
            dialogRef.current?.close();
            onConfirm();
          }}
        >
          {confirmText}
        </Button>
      </div>
    </Modal>
  );
};

export default ConfirmDialog;

import { useRef } from "react";
import { api } from "@/utils/api";

import type { FC, FormEvent } from "react";

import { Button, ToastComponent } from "@/components/ui";
import Field, { INPUT_CLASS } from "@/components/ui/Field";

interface INewMailProps {
  recipient: string;
}

/**
 * Renders a form for sending a mail.
 *
 * @param {INewMailProps} props - The component props.
 * @return {FC} The mail form component.
 */
const NewMail: FC<INewMailProps> = ({ recipient }) => {
  const ctx = api.useUtils();
  const formRef = useRef<HTMLFormElement>(null);

  const { mutate: sendMail, isPending: isLoading } =
    api.paMail.sendMail.useMutation({
      onSuccess: async () => {
        // Only now: a mail that failed to send stays in the form
        formRef.current?.reset();
        ToastComponent({ message: "Mail sent!", type: "success" });
        await Promise.all([
          ctx.paMail.getAllMailByNick.invalidate(),
          ctx.paMail.getSentMailByNick.invalidate(),
        ]);
      },
      onError: () => {
        ToastComponent({ message: "Error ...", type: "error" });
      },
    });

  const handleMailSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);

    sendMail({
      nick: recipient,
      news: String(data.get("news")),
      header: String(data.get("header")),
    });
  };

  return (
    <form
      ref={formRef}
      onSubmit={handleMailSubmit}
      className="flex max-w-2xl flex-col gap-4"
    >
      <Field label="To" htmlFor="nick">
        <input
          type="text"
          id="nick"
          value={recipient}
          readOnly
          className={INPUT_CLASS}
        />
      </Field>
      <Field label="Title" htmlFor="title">
        <input
          type="text"
          id="title"
          name="header"
          className={INPUT_CLASS}
          maxLength={200}
          required
        />
      </Field>
      <Field label="Content" htmlFor="content">
        <textarea
          id="content"
          name="news"
          rows={5}
          className={`${INPUT_CLASS} h-auto py-2`}
          maxLength={5000}
          required
        />
      </Field>
      <Button
        type="submit"
        disabled={isLoading}
        extraClasses="w-full sm:w-auto sm:self-start"
      >
        Send
      </Button>
    </form>
  );
};

export default NewMail;

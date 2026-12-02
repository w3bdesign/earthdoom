import { ToastComponent } from "@/components/ui";
import MessageTable from "@/components/ui/tables/MessageTable";

import type { FC } from "react";
import type { PaMail } from "@prisma/client";

import { api } from "@/utils/api";
import { applyOptimistic } from "@/utils/optimistic";

interface IMailTableProps {
  mail: PaMail[];
  /** Owner of the inbox: the cache key for the optimistic delete */
  nick: string;
}

/**
 * Renders a table of emails and allows the user to delete individual emails.
 *
 * @param {IMailTableProps} mail - the list of emails to display
 * @return {JSX.Element} - the email table component
 */
const MailTable: FC<IMailTableProps> = ({ mail, nick }) => {
  const ctx = api.useUtils();

  const { mutate: deleteSingleMail, isPending: isDeletingMail } =
    api.paMail.deleteEmail.useMutation({
      // Optimistic: the row (and its unread badge count) disappears immediately
      onMutate: async ({ id }) => {
        const rollbacks = await Promise.all([
          applyOptimistic(ctx.paMail.getAllMailByNick, { nick }, (old) => ({
            mail: old.mail.filter((item) => item.id !== id),
          })),
          applyOptimistic(ctx.paMail.getUnseenMailByUserId, { nick }, (old) => ({
            email: old.email.filter((item) => item.id !== id),
          })),
        ]);
        return { rollback: () => rollbacks.forEach((undo) => undo()) };
      },
      onSuccess: () => {
        ToastComponent({ message: "Mail deleted", type: "success" });
      },
      onError: (_error, _variables, context) => {
        context?.rollback();
        ToastComponent({ message: "Failed to delete", type: "error" });
      },
      onSettled: async () => {
        await Promise.all([
          ctx.paMail.getAllMailByNick.invalidate(),
          ctx.paMail.getUnseenMailByUserId.invalidate(),
        ]);
      },
    });

  if (mail.length === 0) {
    return <p className="px-4 py-6 text-sm text-muted">No email to display</p>;
  }

  return (
    <MessageTable
      items={mail}
      timeColumnLabel="Sent"
      isDeleting={isDeletingMail}
      onDelete={(id) => deleteSingleMail({ id })}
    />
  );
};

export default MailTable;

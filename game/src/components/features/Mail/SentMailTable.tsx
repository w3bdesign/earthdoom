import MessageTable from "@/components/ui/tables/MessageTable";

import type { FC } from "react";
import type { PaMail } from "@/generated/prisma/browser";

interface ISentMailTableProps {
  mail: (PaMail & { toNick: string })[];
}

/**
 * Read-only list of mail the player has sent. There is no delete action: each
 * mail is a single row, so deleting it here would remove the recipient's copy.
 */
const SentMailTable: FC<ISentMailTableProps> = ({ mail }) => {
  if (mail.length === 0) {
    return <p className="px-4 py-6 text-sm text-muted">No sent mail</p>;
  }

  return (
    <MessageTable
      // Drop `seen` so the sender never sees a "New" badge on their own mail
      items={mail.map(({ seen: _seen, ...item }) => ({
        ...item,
        subtitle: `To ${item.toNick}`,
      }))}
      timeColumnLabel="Sent"
    />
  );
};

export default SentMailTable;

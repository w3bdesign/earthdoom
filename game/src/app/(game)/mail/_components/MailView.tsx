"use client";

import { api } from "@/utils/api";
import { applyOptimistic } from "@/utils/optimistic";
import { usePlayerData } from "@/utils/usePlayerData";
import { Layout } from "@/components/common/Layout";
import MailTable from "@/components/features/Mail/MailTable";
import { Button, ToastComponent } from "@/components/ui";
import { PageSkeleton } from "@/components/ui/Skeleton";
import PageHeader from "@/components/ui/PageHeader";
import Panel from "@/components/ui/Panel";
import NewMail from "@/components/features/Mail/NewMail";

/**
 * Renders the Mail component and fetches the user's mail data from the server.
 *
 * @return {JSX.Element} The JSX element for the Mail component.
 */
interface MailViewProps {
  /** From `?nick=`: opens a new mail to this player */
  recipientNick?: string;
}

const Mail = ({ recipientNick }: MailViewProps) => {
  const ctx = api.useUtils();

  const { paPlayer, isAuthenticated, user } = usePlayerData();

  const { data: paMail } = api.paMail.getAllMailByNick.useQuery(
    { nick: user?.username ?? "" },
    { enabled: isAuthenticated },
  );

  const nick = user?.username ?? "";

  const { mutate: markAsSeen } = api.paMail.markAsSeen.useMutation({
    // Optimistic: the inbox and the unread badge update before the server answers
    onMutate: async () => {
      const rollbacks = await Promise.all([
        applyOptimistic(ctx.paMail.getAllMailByNick, { nick }, (old) => ({
          mail: old.mail.map((mail) => ({ ...mail, seen: 1 })),
        })),
        applyOptimistic(ctx.paMail.getUnseenMailByUserId, { nick }, () => ({
          email: [],
        })),
      ]);
      return { rollback: () => rollbacks.forEach((undo) => undo()) };
    },
    onSuccess: () => {
      ToastComponent({ message: "Mail marked as seen", type: "success" });
    },
    onError: (_error, _variables, context) => {
      context?.rollback();
      ToastComponent({ message: "Database error", type: "error" });
    },
    onSettled: async () => {
      await Promise.all([
        ctx.paMail.getAllMailByNick.invalidate(),
        ctx.paMail.getUnseenMailByUserId.invalidate(),
      ]);
    },
  });

  if (!isAuthenticated) {
    return null;
  }

  if (!paMail || !paPlayer) {
    return (
      <Layout>
        <PageSkeleton />
      </Layout>
    );
  }

  const hasUnseenEmail = paMail.mail.some((mail) => mail.seen === 0);

  return (
    <Layout paPlayer={paPlayer}>
      <PageHeader
        title="Mail"
        description="To write to a player, use Mail next to their name in the Ranking."
        actions={
          hasUnseenEmail && (
            <MarkAllSeenButton
              onClick={() => markAsSeen({ sentTo: paPlayer.id })}
            />
          )
        }
      />
      <div className="flex flex-col gap-4">
        {recipientNick && (
          <NewMailSection paPlayer={paPlayer} recipientNick={recipientNick} />
        )}
        <MailTableSection mail={paMail.mail} nick={nick} />
      </div>
    </Layout>
  );
};

/** Button to mark all mails as seen */
const MarkAllSeenButton = ({ onClick }: { onClick: () => void }) => (
  <Button variant="secondary" onClick={onClick}>
    Mark all as seen
  </Button>
);

/** Mail table wrapper with overflow handling */
const MailTableSection = ({
  mail,
  nick,
}: {
  mail: Parameters<typeof MailTable>[0]["mail"];
  nick: string;
}) => (
  <Panel title="Inbox" meta={`${mail.length}`} flush>
    <MailTable mail={mail} nick={nick} />
  </Panel>
);

/** New mail composition section */
const NewMailSection = ({
  paPlayer,
  recipientNick,
}: {
  paPlayer: Parameters<typeof NewMail>[0]["paPlayer"];
  recipientNick: string;
}) => (
  <Panel title={`New mail to ${recipientNick}`}>
    <NewMail paPlayer={paPlayer} recipient={recipientNick} />
  </Panel>
);

export default Mail;

import type { FC } from "react";
import type { IconType } from "react-icons";
import type { PaPlayerBase } from "@/types/player";

import Link from "next/link";
import { useUser } from "@clerk/nextjs";
import { LuEye, LuMail, LuSwords, LuShield } from "react-icons/lu";

import { ENABLE_NEWBIE_PROTECTION } from "@/components/ui/tables/constants/NEWBIE_PROTECTION";

interface RankingActionsProps {
  playerNick: string;
  newbie: number;
  currentPlayer: PaPlayerBase;
}

interface ActionLinkProps {
  href: string;
  className: string;
  title: string;
  tooltip: string;
  icon: IconType;
  disabled?: boolean;
}

const BASE_CLASS =
  "inline-flex h-9 items-center gap-1.5 rounded-md border px-2.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50";

/** A link that looks like a button; while `disabled`, a disabled button instead. */
const ActionLink: FC<ActionLinkProps> = ({
  href,
  className,
  title,
  tooltip,
  icon: Icon,
  disabled = false,
}) => {
  const shared = {
    className: `${BASE_CLASS} ${className}`,
    title: tooltip,
    "aria-label": tooltip,
  };
  const content = (
    <>
      <Icon aria-hidden className="h-4 w-4" />
      <span className="hidden sm:inline lg:hidden xl:inline">{title}</span>
    </>
  );

  if (disabled) {
    return (
      <button type="button" disabled {...shared}>
        {content}
      </button>
    );
  }
  // No prefetch: the ranking has up to four of these on every row
  return (
    <Link href={href} prefetch={false} {...shared}>
      {content}
    </Link>
  );
};

const computeShipCount = (player: PaPlayerBase): number =>
  player.astropods +
  player.infinitys +
  player.wraiths +
  player.warfrigs +
  player.destroyers +
  player.scorpions;

const RankingActions: FC<RankingActionsProps> = ({
  playerNick,
  newbie = 0,
  currentPlayer,
}) => {
  const { user } = useUser();

  // Don't show actions for the current user
  if (user?.username === playerNick) {
    return <span className="text-sm text-muted">You</span>;
  }

  const hasTroops = computeShipCount(currentPlayer) > 0;
  const isProtected = ENABLE_NEWBIE_PROTECTION && newbie > 0;

  const target = encodeURIComponent(playerNick);

  const attackTooltip = isProtected
    ? `Player is protected for ${newbie} more ticks`
    : `Attack ${playerNick}`;

  return (
    <div className="flex items-center gap-2">
      <ActionLink
        href={`/mail?nick=${target}`}
        className="border-line-strong bg-raised text-ink hover:bg-line"
        title="Mail"
        tooltip={`Mail ${playerNick}`}
        icon={LuMail}
      />
      <ActionLink
        href={`/spying?target=${target}`}
        className="border-line-strong bg-raised text-ink hover:bg-line"
        title="Spy"
        tooltip={`Spy on ${playerNick}`}
        icon={LuEye}
      />
      {hasTroops && (
        <>
          <ActionLink
            href={`/military?target=${target}&action=attack`}
            className="border-hostile/40 bg-hostile/10 text-hostile hover:bg-hostile/20"
            title="Attack"
            tooltip={attackTooltip}
            icon={LuSwords}
            disabled={isProtected}
          />
          <ActionLink
            href={`/military?target=${target}&action=defend`}
            className="border-friendly/35 bg-friendly/10 text-friendly hover:bg-friendly/20"
            title="Defend"
            tooltip={`Defend ${playerNick}`}
            icon={LuShield}
          />
        </>
      )}
    </div>
  );
};

export default RankingActions;

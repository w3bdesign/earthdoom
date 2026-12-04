import { useState } from "react";
import Link from "next/link";
import { LuShield, LuSwords } from "react-icons/lu";

import { api } from "@/utils/api";
import { formatNumber, getShipCount } from "@/utils/functions";
import { ENERGY_PER_SHIP } from "@/components/features/Energy/constants/ENERGY";

import type { FC, FormEvent } from "react";
import type { PaPlayer } from "@/types/player";

import { Button, ToastComponent } from "@/components/ui";
import Field, { INPUT_CLASS } from "@/components/ui/Field";
import Panel from "@/components/ui/Panel";

export type { PaPlayer } from "@/types/player";

export type Mode = "attack" | "defend";

interface IMilitaryProps {
  paPlayer: PaPlayer;
  /** Pre-filled target nick, e.g. from `/military?target=` (Ranking page) */
  initialTarget?: string;
  /** Pre-selected mode, e.g. from `/military?action=defend` */
  initialMode?: Mode;
}

/** How the submit button looks for each mission */
const SUBMIT: Record<
  Mode,
  { label: string; variant: "danger" | "primary"; icon: typeof LuSwords }
> = {
  attack: { label: "Launch attack", variant: "danger", icon: LuSwords },
  defend: { label: "Send defence", variant: "primary", icon: LuShield },
};

/** Attack or defend, chosen with a two-option segmented control */
const ModeSwitch: FC<{ mode: Mode; onChange: (mode: Mode) => void }> = ({
  mode,
  onChange,
}) => (
  <fieldset>
    <legend className="sr-only">Mission</legend>
    <div className="grid grid-cols-2 gap-1 rounded-lg border border-line bg-sunken p-1">
      {(
        [
          { value: "attack", label: "Attack", icon: LuSwords },
          { value: "defend", label: "Defend", icon: LuShield },
        ] as const
      ).map(({ value, label, icon: Icon }) => (
        <label
          key={value}
          className={`flex h-9 cursor-pointer items-center justify-center gap-2 rounded-md text-sm font-semibold transition-colors has-focus-visible:outline-2 has-focus-visible:outline-accent has-focus-visible:outline-solid ${
            mode === value
              ? value === "attack"
                ? "bg-hostile/15 text-hostile"
                : "bg-friendly/15 text-friendly"
              : "text-muted hover:text-ink"
          }`}
        >
          <input
            type="radio"
            name="mission"
            value={value}
            checked={mode === value}
            onChange={() => onChange(value)}
            className="sr-only"
          />
          <Icon aria-hidden className="h-4 w-4" />
          {label}
        </label>
      ))}
    </div>
  </fieldset>
);

/** Why the mission cannot be sent yet, or null when it can. */
const missionError = (
  nick: string,
  mode: Mode,
  energyCost: number,
  energy: number,
): string | null => {
  if (!nick) return "Enter the nick of the player to " + mode;
  const canAffordAttack = energy >= energyCost && energyCost > 0;
  if (mode === "attack" && !canAffordAttack) {
    return `You need ${formatNumber(energyCost - energy)} more energy to attack`;
  }
  return null;
};

/** Sends a fleet; the server checks the cost and tells the targeted player. */
const useSendFleet = () => {
  const ctx = api.useUtils();

  const { mutate, isPending } = api.paMilitary.militaryAction.useMutation({
    onSuccess: async () => {
      ToastComponent({ message: "Troops are on their way", type: "success" });
      await ctx.paUsers.getPlayerByNick.invalidate();
    },
    onError: (error) => {
      ToastComponent({
        message: error.data?.code === "BAD_REQUEST" ? error.message : "Error ...",
        type: "error",
      });
    },
  });

  return { sendFleet: mutate, isSending: isPending };
};

/** Shown instead of the form when the player has nothing to send. */
const NoShipsPanel = () => (
  <Panel title="Send fleet">
    <p className="text-sm text-muted">
      You have no ships yet.{" "}
      <Link
        href="/production"
        className="font-semibold text-accent hover:underline"
      >
        Train units in Production
      </Link>
      .
    </p>
  </Panel>
);

/** Shown while a fleet is out; an attacking fleet can be called back. */
const FleetAwayPanel: FC<{ paPlayer: PaPlayer }> = ({ paPlayer }) => {
  const ctx = api.useUtils();
  const { mutate: retreatTroops, isPending: isRetreating } =
    api.paMilitary.retreatTroops.useMutation({
      onSuccess: async () => {
        ToastComponent({ message: "Troops are returning", type: "success" });
        await ctx.paUsers.getPlayerByNick.invalidate();
      },
      onError: () => {
        ToastComponent({ message: "Error ...", type: "error" });
      },
    });

  return (
    <Panel title="Fleet away">
      <p className="text-sm text-muted">
        Your fleet is out on a mission. You can send it again once it is home.
      </p>
      {paPlayer.war > 0 && (
        <Button
          variant="danger"
          extraClasses="mt-4 w-full sm:w-auto"
          disabled={isRetreating}
          onClick={() => retreatTroops()}
        >
          Retreat
        </Button>
      )}
    </Panel>
  );
};

/** Ships in the fleet and what sending it costs. */
const FleetSummary: FC<{
  shipCount: number;
  energyCost: number;
  energy: number;
  isAttack: boolean;
  /** Not enough energy for this attack */
  short: boolean;
}> = ({ shipCount, energyCost, energy, isAttack, short }) => (
  <dl className="grid grid-cols-2 gap-3 rounded-md border border-line bg-sunken px-3 py-2.5 text-sm">
    <div>
      <dt className="text-xs text-muted">Ships sent</dt>
      <dd className="font-semibold tabular-nums">{formatNumber(shipCount)}</dd>
    </div>
    <div>
      <dt className="text-xs text-muted">Energy cost</dt>
      <dd
        className={`font-semibold tabular-nums ${short ? "text-hostile" : ""}`}
      >
        {isAttack
          ? `${formatNumber(energyCost)} of ${formatNumber(energy)}`
          : "Free"}
      </dd>
    </div>
  </dl>
);

const Military: FC<IMilitaryProps> = ({
  paPlayer,
  initialTarget = "",
  initialMode = "attack",
}) => {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [target, setTarget] = useState<string>(initialTarget);
  const [error, setError] = useState<string>("");

  const { sendFleet, isSending } = useSendFleet();

  const shipCount = getShipCount(paPlayer);
  if (shipCount === 0) return <NoShipsPanel />;
  if (paPlayer.war !== 0 || paPlayer.def !== 0) {
    return <FleetAwayPanel paPlayer={paPlayer} />;
  }

  const energyCost = ENERGY_PER_SHIP * shipCount;
  const canAffordAttack = paPlayer.energy >= energyCost && energyCost > 0;
  const isAttack = mode === "attack";
  const blockedByEnergy = isAttack && !canAffordAttack;
  const submit = SUBMIT[mode];

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nick = target.trim();
    const problem = missionError(nick, mode, energyCost, paPlayer.energy);
    setError(problem ?? "");
    if (problem) return;
    sendFleet({ target: nick, mode });
  };
  const clearErrorAnd =
    <T,>(update: (value: T) => void) =>
    (value: T) => {
      update(value);
      setError("");
    };

  return (
    <Panel title="Send fleet">
      <form noValidate onSubmit={handleSubmit} className="flex flex-col gap-4">
        <ModeSwitch mode={mode} onChange={clearErrorAnd(setMode)} />
        <Field
          label="Target"
          htmlFor="military-target"
          hint={`Nick of the player to ${mode}`}
        >
          <input
            id="military-target"
            type="text"
            name="target"
            autoComplete="off"
            value={target}
            onChange={(event) => clearErrorAnd(setTarget)(event.target.value)}
            aria-invalid={!!error}
            aria-describedby={error ? "military-error" : undefined}
            className={INPUT_CLASS}
          />
        </Field>
        <FleetSummary
          shipCount={shipCount}
          energyCost={energyCost}
          energy={paPlayer.energy}
          isAttack={isAttack}
          short={blockedByEnergy}
        />
        {error && (
          <p id="military-error" role="alert" className="text-sm text-hostile">
            {error}
          </p>
        )}
        <Button
          type="submit"
          variant={submit.variant}
          disabled={isSending || blockedByEnergy}
          extraClasses="w-full sm:w-auto sm:self-start"
        >
          <submit.icon aria-hidden />
          {submit.label}
        </Button>
      </form>
    </Panel>
  );
};

export default Military;

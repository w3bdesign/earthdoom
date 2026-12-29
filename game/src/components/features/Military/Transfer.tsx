import { useState } from "react";
import { LuHouse, LuRocket } from "react-icons/lu";

import { api } from "@/utils/api";
import {
  baseField,
  formatNumber,
  getBaseShipCount,
  getShipCount,
  type ShipField,
} from "@/utils/functions";
import { SHIPS } from "@/components/ui/tables/UnitsTable";

import type { FC, FormEvent } from "react";
import type { PaPlayer } from "@/types/player";

import { Button, ToastComponent } from "@/components/ui";
import Field, { hintId, INPUT_CLASS } from "@/components/ui/Field";
import Panel from "@/components/ui/Panel";

import SegmentedControl, { type SegmentOption } from "./SegmentedControl";

type Direction = "toSquad" | "toBase";

const DIRECTION_OPTIONS = [
  {
    value: "toSquad",
    label: "To squad",
    icon: LuRocket,
    activeClass: "bg-accent/15 text-accent",
  },
  {
    value: "toBase",
    label: "To base",
    icon: LuHouse,
    activeClass: "bg-accent/15 text-accent",
  },
] as const satisfies readonly SegmentOption<Direction>[];

/** Where the units come from, for messages */
const SOURCE: Record<Direction, string> = {
  toSquad: "base",
  toBase: "squad",
};

/** Ships of this type that can be moved in this direction. */
const availableToMove = (
  paPlayer: PaPlayer,
  unit: ShipField,
  direction: Direction,
): number => Number(paPlayer[direction === "toBase" ? unit : baseField(unit)]);

/** Why the transfer cannot be made yet, or null when it can. */
export const transferError = (
  rawAmount: string,
  available: number,
  unitLabel: string,
  direction: Direction,
): string | null => {
  const amount = Number(rawAmount);
  if (!rawAmount.trim() || !Number.isInteger(amount) || amount <= 0) {
    return "Enter how many units to transfer";
  }
  if (amount > available) {
    return `You only have ${formatNumber(available)} ${unitLabel} in your ${SOURCE[direction]}`;
  }
  return null;
};

/** Moves ships between squad and base; the server checks the player has them. */
const useTransferUnits = (onDone: () => void) => {
  const ctx = api.useUtils();

  const { mutate, isPending } = api.paMilitary.transferUnits.useMutation({
    onSuccess: async () => {
      ToastComponent({ message: "Units transferred", type: "success" });
      onDone();
      await ctx.paUsers.getPlayerByNick.invalidate();
    },
    onError: (error) => {
      ToastComponent({
        message:
          error.data?.code === "BAD_REQUEST" ? error.message : "Error ...",
        type: "error",
      });
    },
  });

  return { transfer: mutate, isTransferring: isPending };
};

/** Each ship type's split between squad and base. */
const DeploymentTable: FC<{ paPlayer: PaPlayer }> = ({ paPlayer }) => (
  <table className="w-full text-sm">
    <caption className="sr-only">Ships in squad and base</caption>
    <thead>
      <tr className="text-xs text-muted">
        <th scope="col" className="pb-2 text-left font-medium">
          Ship
        </th>
        <th scope="col" className="pb-2 text-right font-medium">
          Squad
        </th>
        <th scope="col" className="pb-2 text-right font-medium">
          Base
        </th>
      </tr>
    </thead>
    <tbody className="divide-y divide-line">
      {SHIPS.map(({ label, field }) => {
        const squad = Number(paPlayer[field]);
        const base = Number(paPlayer[baseField(field)]);
        return (
          <tr key={field}>
            <th scope="row" className="py-1.5 text-left font-normal text-muted">
              {label}
            </th>
            <td
              className={`py-1.5 text-right tabular-nums ${squad === 0 ? "text-muted" : "text-ink"}`}
            >
              {formatNumber(squad)}
            </td>
            <td
              className={`py-1.5 text-right tabular-nums ${base === 0 ? "text-muted" : "text-ink"}`}
            >
              {formatNumber(base)}
            </td>
          </tr>
        );
      })}
    </tbody>
  </table>
);

interface ITransferProps {
  paPlayer: PaPlayer;
}

/**
 * Moves ships between the squad (sent on missions) and base (stays home).
 * Hidden when the player owns no ships at all.
 */
const Transfer: FC<ITransferProps> = ({ paPlayer }) => {
  const [direction, setDirection] = useState<Direction>("toBase");
  const [unit, setUnit] = useState<ShipField>(SHIPS[0].field);
  const [amount, setAmount] = useState<string>("");
  const [error, setError] = useState<string>("");

  const { transfer, isTransferring } = useTransferUnits(() => setAmount(""));

  const squadCount = getShipCount(paPlayer);
  const baseCount = getBaseShipCount(paPlayer);
  if (squadCount + baseCount === 0) return null;

  const fleetAway = paPlayer.war !== 0 || paPlayer.def !== 0;
  const unitLabel = SHIPS.find((ship) => ship.field === unit)?.label ?? unit;
  const available = availableToMove(paPlayer, unit, direction);

  const clearErrorAnd =
    <T,>(update: (value: T) => void) =>
    (value: T) => {
      update(value);
      setError("");
    };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (fleetAway) return;
    const problem = transferError(amount, available, unitLabel, direction);
    setError(problem ?? "");
    if (problem) return;
    transfer({ unit, amount: Number(amount), direction });
  };

  return (
    <Panel
      title="Transfer units"
      meta={`${formatNumber(squadCount)} in squad · ${formatNumber(baseCount)} in base`}
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm text-muted">
          Only your squad is sent on missions. Units in base stay home.
        </p>
        <DeploymentTable paPlayer={paPlayer} />
        {fleetAway && (
          <p className="text-sm text-caution">
            Units can not be transferred while your fleet is away.
          </p>
        )}
        <form noValidate onSubmit={handleSubmit}>
          <fieldset disabled={fleetAway} className="flex flex-col gap-4">
            <SegmentedControl
              legend="Transfer direction"
              name="transfer-direction"
              value={direction}
              options={DIRECTION_OPTIONS}
              onChange={clearErrorAnd(setDirection)}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Unit" htmlFor="transfer-unit">
                <select
                  id="transfer-unit"
                  name="unit"
                  value={unit}
                  onChange={(event) =>
                    clearErrorAnd(setUnit)(event.target.value as ShipField)
                  }
                  className={INPUT_CLASS}
                >
                  {SHIPS.map(({ label, field }) => (
                    <option key={field} value={field}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                label="Amount"
                htmlFor="transfer-amount"
                hint={`${formatNumber(available)} available in ${SOURCE[direction]}`}
              >
                <div className="flex gap-2">
                  <input
                    id="transfer-amount"
                    type="number"
                    name="amount"
                    inputMode="numeric"
                    min={1}
                    step={1}
                    autoComplete="off"
                    value={amount}
                    onChange={(event) =>
                      clearErrorAnd(setAmount)(event.target.value)
                    }
                    aria-invalid={!!error}
                    aria-describedby={`${error ? "transfer-error " : ""}${hintId("transfer-amount")}`}
                    className={INPUT_CLASS}
                  />
                  <Button
                    variant="secondary"
                    disabled={available === 0}
                    onClick={() => clearErrorAnd(setAmount)(String(available))}
                  >
                    Max
                  </Button>
                </div>
              </Field>
            </div>
            {error && (
              <p
                id="transfer-error"
                role="alert"
                className="text-sm text-hostile"
              >
                {error}
              </p>
            )}
            <Button
              type="submit"
              disabled={isTransferring}
              extraClasses="w-full sm:w-auto sm:self-start"
            >
              Transfer
            </Button>
          </fieldset>
        </form>
      </div>
    </Panel>
  );
};

export default Transfer;

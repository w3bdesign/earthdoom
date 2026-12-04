import type { FC } from "react";
import type { PaPlayer } from "@/components/features/Military/Military";

import Panel from "@/components/ui/Panel";
import StatList from "@/components/ui/StatList";

import {
  formatNumber,
  getBaseShipCount,
  getShipCount,
  shipTotal,
  type ShipField,
} from "@/utils/functions";

interface UnitsTableProps {
  paPlayer: PaPlayer;
}

export const SHIPS = [
  { label: "Astropods", field: "astropods" },
  { label: "Infinitys", field: "infinitys" },
  { label: "Wraiths", field: "wraiths" },
  { label: "Warfrigs", field: "warfrigs" },
  { label: "Destroyers", field: "destroyers" },
  { label: "Scorpions", field: "scorpions" },
] as const satisfies readonly { label: string; field: ShipField }[];

/** The player's ships (squad and base together), with the total in the title. */
const UnitsTable: FC<UnitsTableProps> = ({ paPlayer }) => (
  <Panel
    title="Units"
    meta={`${formatNumber(getShipCount(paPlayer) + getBaseShipCount(paPlayer))} total`}
  >
    <StatList
      label="Units"
      stats={SHIPS.map(({ label, field }) => ({
        label,
        value: shipTotal(paPlayer, field),
      }))}
    />
  </Panel>
);

export default UnitsTable;

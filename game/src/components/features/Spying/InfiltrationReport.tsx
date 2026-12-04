import type { FC } from "react";
import type { ScanReport } from "@/server/api/routers/paSpying";

import Panel from "@/components/ui/Panel";
import { formatNumber } from "@/utils/functions";

import { BDU_LABELS, INFILTRATION, UNIT_LABELS } from "./constants/SPYING";

type Row = [label: string, value: string];

const countRows = <K extends string>(
  labels: Record<K, string>,
  counts: Record<K, number>,
): Row[] =>
  (Object.keys(labels) as K[]).map((key) => [
    labels[key],
    formatNumber(counts[key]),
  ]);

const reportRows = (report: ScanReport): Row[] => {
  switch (report.type) {
    case "basic": {
      const b = report.basic;
      return [
        ["Score", formatNumber(b.score)],
        ["Titanium", formatNumber(b.metal)],
        ["Credits", formatNumber(b.crystal)],
        ["Titanium mines", formatNumber(b.asteroid_metal)],
        ["Civilians", formatNumber(b.civilians)],
        ["Houses", formatNumber(b.asteroid_crystal)],
        ["Undeveloped land", formatNumber(b.ui_roids)],
        ["Sleep", b.sleep ? "ON" : "OFF"],
        ["BDU", formatNumber(b.bdu)],
        ["Units", formatNumber(b.units)],
      ];
    }
    case "unit":
      return countRows(UNIT_LABELS, report.units);
    case "bdu":
      return countRows(BDU_LABELS, report.bdu);
  }
};

/** The result of the latest infiltration scan */
const InfiltrationReport: FC<{ report: ScanReport }> = ({ report }) => (
  <Panel
    title={`${INFILTRATION[report.type].name} report on ${report.target.nick}`}
    meta={`#${report.target.id}`}
    flush
  >
    <dl className="divide-y divide-line">
      {reportRows(report).map(([label, value]) => (
        <div
          key={label}
          className="flex justify-between gap-4 px-4 py-2 text-sm"
        >
          <dt className="text-muted">{label}</dt>
          <dd className="font-medium text-ink tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  </Panel>
);

export default InfiltrationReport;

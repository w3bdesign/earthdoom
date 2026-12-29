import { useState } from "react";

import type { FC, FormEvent } from "react";
import type { PaPlayer } from "@/types/player";
import type { ScanReport } from "@/server/api/routers/paSpying";

import { api } from "@/utils/api";
import { formatNumber } from "@/utils/functions";
import { Button, ToastComponent } from "@/components/ui";
import Field, { INPUT_CLASS } from "@/components/ui/Field";
import Panel from "@/components/ui/Panel";

import InfiltrationReport from "./InfiltrationReport";
import {
  INFILTRATION,
  INFILTRATION_TYPES,
  type InfiltrationType,
} from "./constants/SPYING";

interface InfiltrationPanelProps {
  paPlayer: PaPlayer;
  initialTarget?: string;
}

/** Unit and BDU infiltration stay hidden until their research is done, as in spying.php */
const isAvailable = (paPlayer: PaPlayer, type: InfiltrationType) => {
  const scan = INFILTRATION[type];
  return !("requires" in scan) || paPlayer[scan.requires] === 1;
};

/** Why the scan cannot start yet, or null when it can */
const scanError = (nick: string, energy: number, cost: number) => {
  if (!nick) return "Enter the nick of the player to spy on";
  if (energy < cost) return "Not enough energy";
  return null;
};

const useScan = (onReport: (report: ScanReport) => void) => {
  const ctx = api.useUtils();

  return api.paSpying.spyingScan.useMutation({
    onSuccess: async (report) => {
      onReport(report);
      ToastComponent({ message: "Infiltration complete", type: "success" });
      await ctx.paUsers.getPlayerByNick.invalidate();
    },
    onError: (error) => {
      const code = error.data?.code;
      ToastComponent({
        message:
          code === "BAD_REQUEST" || code === "NOT_FOUND"
            ? error.message
            : "Error ...",
        type: "error",
      });
    },
  });
};

/** Basic, unit and BDU infiltration of another player, paid for with energy */
const InfiltrationPanel: FC<InfiltrationPanelProps> = ({
  paPlayer,
  initialTarget = "",
}) => {
  const [targetNick, setTargetNick] = useState(initialTarget);
  const [error, setError] = useState("");
  const [report, setReport] = useState<ScanReport | null>(null);
  const { mutate, isPending, variables } = useScan(setReport);

  const scans = INFILTRATION_TYPES.filter((type) =>
    isAvailable(paPlayer, type),
  );

  const startScan = (scanType: InfiltrationType) => {
    const nick = targetNick.trim();
    const problem = scanError(
      nick,
      paPlayer.energy,
      INFILTRATION[scanType].energy,
    );
    setError(problem ?? "");
    if (problem) return;
    mutate({ scanType, targetNick: nick });
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    startScan("basic");
  };

  return (
    <div className="flex flex-col gap-4">
      <Panel
        title="Infiltration"
        meta={`${formatNumber(paPlayer.energy)} energy`}
      >
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <Field label="Target nick" htmlFor="infiltration-target">
            <input
              id="infiltration-target"
              className={INPUT_CLASS}
              value={targetNick}
              onChange={(event) => {
                setTargetNick(event.target.value);
                setError("");
              }}
              aria-invalid={!!error}
              aria-describedby={error ? "infiltration-error" : undefined}
              placeholder="Nick"
              autoComplete="off"
            />
          </Field>
          {error && (
            <p
              id="infiltration-error"
              role="alert"
              className="text-sm text-hostile"
            >
              {error}
            </p>
          )}
          <ul className="divide-y divide-line">
            {scans.map((type) => {
              const scan = INFILTRATION[type];
              const isRunning = isPending && variables?.scanType === type;
              return (
                <li
                  key={type}
                  className="flex flex-wrap items-center justify-between gap-3 py-3"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink">
                      {scan.name}{" "}
                      <span className="font-normal text-muted">
                        ({formatNumber(scan.energy)} energy)
                      </span>
                    </p>
                    <p className="text-sm text-muted">{scan.description}</p>
                  </div>
                  <Button
                    size="sm"
                    disabled={isPending}
                    onClick={() => startScan(type)}
                    aria-label={`Scan with ${scan.name.toLowerCase()}`}
                  >
                    {isRunning ? "Scanning ..." : "Scan"}
                  </Button>
                </li>
              );
            })}
          </ul>
        </form>
      </Panel>
      {report && <InfiltrationReport report={report} />}
    </div>
  );
};

export default InfiltrationPanel;

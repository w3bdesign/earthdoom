import type { RefObject } from "react";
import type { FC } from "react";
import type { Building } from "@/components/features/Construct/types/types";
import type { PaPlayerBase } from "@/types/player";
import type { TMutateType } from "./AdvancedDataTable";

import { LuCheck, LuHourglass } from "react-icons/lu";

import Button from "../../../common/Button";
import ActionStatus, { ACTION_WIDTH } from "../../ActionStatus";
import ToastComponent from "../../notifications/ToastComponent";

import { canAffordToTrain } from "@/utils/functions";
import {
  buildShortfall,
  canAffordOne,
  canBeOrdered,
  isShortOfResources,
} from "@/utils/affordability";

interface IActionButtonProps {
  isLoading: boolean;
  paPlayer: PaPlayerBase[];
  building?: Building;
  mutate: TMutateType;
  actionText?: string;
  actionInProgress?: string;
  inputAmountRef?: RefObject<HTMLInputElement | null>;
  disabled?: boolean;
  considerLand?: boolean;
}

/** Get the numeric value from the input ref, defaulting to 0 */
function getInputAmount(
  inputAmountRef?: RefObject<HTMLInputElement | null>,
): number {
  return Number(inputAmountRef?.current?.value) || 0;
}

/** The status of a building or research that was already started */
function BuildStatus({ fieldValue }: { fieldValue: number }) {
  if (fieldValue >= 2) {
    return (
      <ActionStatus tone="caution" icon={LuHourglass}>
        {fieldValue} ticks left
      </ActionStatus>
    );
  }
  if (fieldValue === 1) {
    return (
      <ActionStatus tone="friendly" icon={LuCheck}>
        Done
      </ActionStatus>
    );
  }
  return null;
}

/** Handle the click action: validate inputs and call mutate */
function handleActionClick(
  paPlayer: PaPlayerBase[],
  building: Building,
  inputAmountRef: RefObject<HTMLInputElement | null> | undefined,
  considerLand: boolean | undefined,
  mutate: TMutateType,
): void {
  const player = paPlayer[0];
  if (!player?.id) return;

  const hasInputField =
    building.hasInputField === 1 || Number(building.hasInputField) === 1;

  const amount = getInputAmount(inputAmountRef);

  if (hasInputField && amount <= 0) {
    ToastComponent({
      message: "Quantity needs to be more than 0",
      type: "error",
    });
    return;
  }

  if (
    !canAffordToTrain(
      paPlayer,
      building.buildingCostCrystal,
      building.buildingCostTitanium,
      amount,
      considerLand,
    )
  ) {
    ToastComponent({ message: "You can not afford this", type: "error" });
    return;
  }

  mutate({
    buildingFieldName: building.buildingFieldName,
    buildingETA: building.buildingETA,
    buildingCostCrystal: building.buildingCostCrystal,
    buildingCostTitanium: building.buildingCostTitanium,
    unitAmount: amount,
  });
}

const ActionButton: FC<IActionButtonProps> = ({
  isLoading,
  paPlayer,
  building,
  mutate,
  actionText,
  actionInProgress,
  inputAmountRef,
  disabled,
  considerLand,
}) => {
  const player = paPlayer[0];
  if (!player || !building) {
    return null;
  }

  if (!canBeOrdered(player, building)) {
    return (
      <BuildStatus fieldValue={Number(player[building.buildingFieldName])} />
    );
  }

  const canAfford = canAffordOne(player, building, considerLand);
  const isDisabled = isLoading || disabled || !canAfford;
  const shortfall = buildShortfall(canAfford, player, building, considerLand);
  const hintId = `shortfall-${building.buildingFieldName}`;
  // A resource shortfall is already shown by the coral cost, so the sentence is
  // only for screen readers and hover. Other reasons (such as land) stay visible.
  const hintIsVisual = shortfall && !isShortOfResources(player, building);

  return (
    <div className="flex flex-col items-start gap-1">
      <Button
        disabled={isDisabled}
        aria-describedby={shortfall ? hintId : undefined}
        title={shortfall}
        extraClasses={ACTION_WIDTH}
        onClick={() =>
          handleActionClick(
            paPlayer,
            building,
            inputAmountRef,
            considerLand,
            mutate,
          )
        }
      >
        {isLoading && actionInProgress ? actionInProgress : actionText}
      </Button>
      {shortfall && (
        <p
          id={hintId}
          className={hintIsVisual ? "text-xs text-muted" : "sr-only"}
        >
          {shortfall}
        </p>
      )}
    </div>
  );
};

export default ActionButton;

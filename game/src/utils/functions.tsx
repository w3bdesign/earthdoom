import type {
  PaPlayer,
  PaPlayerBase,
  PaUserWithConstruct,
} from "@/types/player";
import type { IProduction } from "@/components/features/Production/types/types";

interface IStringifierProps {
  value?: unknown;
}

interface IRenderMessageProps {
  title: string;
  message: string;
}

/**
 * Calculates the amount of land discovered based on the number of search attempts.
 *
 * @param {number} searchAttempts - The number of search attempts made.
 * @return {number} The total amount of land discovered.
 */
export const calculateLand = (searchAttempts: number): number => {
  let totalLand = 0;

  for (
    let currentAttempt = 0;
    currentAttempt < searchAttempts;
    currentAttempt++
  ) {
    const randomFactor = Math.floor(Math.random() * (2 + totalLand));
    if (randomFactor < 20) {
      totalLand++;
    }
  }

  return totalLand;
};

/**
 * Renders a message component with a title and a message.
 *
 * @param {IRenderMessageProps} props - The properties of the message component.
 * @param {string} props.title - The title of the message.
 * @param {string} props.message - The content of the message.
 * @return {JSX.Element} The rendered message component.
 */
export const renderMessage = ({ title, message }: IRenderMessageProps) => {
  return (
    <>
      <h1 className="text-2xl font-semibold text-ink">{title}</h1>
      <p className="mt-4 rounded-lg border border-line bg-panel px-5 py-4 text-muted">
        {message}
      </p>
    </>
  );
};

/**
 * Determines if a string is valid JSON or not.
 * @param {string} str - The string to be validated.
 * @returns {boolean} - Returns true if the string is valid JSON, false otherwise.
 */
export const isJSON = (str: string): boolean => {
  let value: unknown = str;
  try {
    value = JSON.parse(str);
  } catch (err) {
    return false;
  }
  return typeof value === "object" && value !== null;
};

const NUMBER_FORMAT = new Intl.NumberFormat("en-US");
const COMPACT_FORMAT = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

/**
 * Formats a number with thousands separators (12480 -> "12,480").
 *
 * @param {number | bigint} value - The number to format.
 * @return {string} The formatted number.
 */
export const formatNumber = (value: number | bigint): string =>
  NUMBER_FORMAT.format(value);

/**
 * Formats a number compactly for narrow screens (12480 -> "12.5K").
 * Numbers below 10,000 keep their full form.
 *
 * @param {number} value - The number to format.
 * @return {string} The compact number.
 */
export const formatCompact = (value: number): string =>
  Math.abs(value) < 10_000 ? formatNumber(value) : COMPACT_FORMAT.format(value);

/**
 * The largest quantity the player can pay for, or null when nothing limits it.
 *
 * @param {PaPlayerBase} paPlayer - The player.
 * @param {number} costCrystal - Credits per unit.
 * @param {number} costTitanium - Titanium per unit.
 * @param {boolean} [considerLand=false] - Also limit by undeveloped land.
 * @return {number | null} The maximum quantity.
 */
export const maximumAffordable = (
  paPlayer: PaPlayerBase,
  costCrystal: number,
  costTitanium: number,
  considerLand = false,
): number | null => {
  const limits: number[] = [];
  if (costCrystal > 0) limits.push(Math.floor(paPlayer.crystal / costCrystal));
  if (costTitanium > 0) limits.push(Math.floor(paPlayer.metal / costTitanium));
  if (considerLand) limits.push(paPlayer.ui_roids);
  return limits.length > 0 ? Math.max(0, Math.min(...limits)) : null;
};

/**
 * Converts a value to a string and renders it as a React element.
 * @param {IStringifierProps} props - The props for the component
 * @returns {JSX.Element} The stringified value as a React element
 */
export const Stringifier = ({ value }: IStringifierProps) => {
  let stringifiedValue: string;
  // We check if the value is a string, number or bigint. If it is, we convert it to a string. Otherwise, we set it to an empty string.
  if (typeof value === "number" || typeof value === "bigint") {
    stringifiedValue = formatNumber(value);
  } else if (typeof value === "string") {
    stringifiedValue = value;
  } else {
    stringifiedValue = "";
  }
  return <span>{stringifiedValue}</span>;
};

/**
 * Calculates the maximum number of units that can be trained based on the player's resources and the production cost of the unit.
 * @param {PaUsers} paPlayer - The player.
 * @param {IProduction} production - The production cost of the unit.
 * @returns {number} - The maximum number of units that can be trained.
 */
export const maximumToTrain = (
  paPlayer: PaPlayerBase,
  production: IProduction,
) => {
  const maxValues = [];
  maxValues.push(Math.floor(paPlayer.crystal / production.buildingCostCrystal));
  if (production.buildingCostTitanium !== 0) {
    maxValues.push(
      Math.floor(paPlayer.metal / production.buildingCostTitanium),
    );
  }
  // We filter out NaN values because if the player has no resources, the division will result in NaN.
  const filteredMaxValues = maxValues.filter((value) => !isNaN(value));
  // We use Math.min to determine the maximum number of units that can be trained.
  return Math.min(...filteredMaxValues);
};

/**
 * Checks if a player can afford to train a unit.
 *
 * @param {PaPlayer[]} paPlayer - The array of players.
 * @param {number} costCrystal - The cost of crystal.
 * @param {number} costTitanium - The cost of titanium.
 * @param {number} [unitAmount=1] - The amount of units to train.
 * @param {boolean} [considerLand=false] - Whether to consider land availability.
 * @returns {boolean} Returns true if the player can afford to train the unit, otherwise false.
 */
export const canAffordToTrain = (
  paPlayer: PaPlayerBase[],
  costCrystal: number,
  costTitanium: number,
  unitAmount: number,
  considerLand: boolean = false,
): boolean => {
  unitAmount = unitAmount || 1;

  const crystalCost = unitAmount * costCrystal;
  const titaniumCost = unitAmount * costTitanium;

  if (!paPlayer[0]) return false;

  if (
    (costCrystal === 0 || crystalCost <= paPlayer[0].crystal) &&
    (costTitanium === 0 || titaniumCost <= paPlayer[0].metal)
  ) {
    if (considerLand && unitAmount > paPlayer[0].ui_roids) {
      return false;
    }
    return (
      paPlayer[0].crystal - crystalCost >= 0 &&
      paPlayer[0].metal - titaniumCost >= 0
    );
  }

  return false;
};

/**
 * Renders income data based on the given player object
 * @param {PaUsers} paPlayer - The player object containing asteroid_metal and civilians properties
 * @returns {Object} - The income data object containing labels, datasets and their respective data
 */
export const renderIncomeData = (paPlayer: PaUserWithConstruct) => {
  const { sats } = paPlayer;

  const tax = 20;
  const extraTitanium = paPlayer.r_immetal ? 1 : 0;
  const extraCrystal = paPlayer.r_imcrystal ? 1 : 0;

  const civilians = paPlayer.civilians || 1000;
  const metalroid = paPlayer.asteroid_metal;

  console.log("Extra crystal:", extraCrystal);

  const incomeCredits = Math.floor((civilians * tax) / 100);

  const incomeCreditsWithTest =
    extraCrystal === 1
      ? incomeCredits + Math.floor(incomeCredits * 0.1)
      : incomeCredits;

  console.log("Extra crystal bonus:", incomeCreditsWithTest);

  /*

  const incomeCreditsWithBonus =
    extraCrystal === 1
      ? incomeCredits + Math.floor(incomeCredits * 0.1)
      : incomeCredits;

      */

  const incomeCreditsWithBonus = incomeCredits;

  const incomeTitanium =
    metalroid * 60 + (extraTitanium === 1 ? Math.floor(metalroid * 0.1) : 0);
  const incomeEnergy = sats * 45;

  return {
    labels: ["Titanium", "Credits", "Energy"],
    datasets: [
      {
        label: "Income",
        data: [incomeTitanium, incomeCreditsWithBonus, incomeEnergy],
        backgroundColor: ["rgba(59, 113, 202, 1)"],
        borderColor: ["rgba(255,255,255,1)"],
        borderWidth: 2,
      },
    ],
  };
};

/** Ship fields a player can send on missions (the squad); each has a `${field}_base` twin. */
export const SHIP_FIELDS = [
  "astropods",
  "infinitys",
  "wraiths",
  "warfrigs",
  "destroyers",
  "scorpions",
] as const;

export type ShipField = (typeof SHIP_FIELDS)[number];

/** The column that holds ships of this type kept at home (base). */
export const baseField = (field: ShipField) => `${field}_base` as const;

/**
 * Calculates the total count of ships in the squad for a given PaUsers object.
 * @param {PaUsers} paPlayer - The PaUsers object to calculate the ship count for.
 * @returns {number} The total count of ships for the given PaUsers object.
 */
export const getShipCount = (paPlayer: PaPlayerBase) =>
  SHIP_FIELDS.reduce((count, field) => count + Number(paPlayer[field]), 0);

/**
 * Calculates the total count of ships kept at home in base.
 * @param {PaUsers} paPlayer - The player.
 * @returns {number} The number of ships in base.
 */
export const getBaseShipCount = (paPlayer: PaPlayerBase) =>
  SHIP_FIELDS.reduce(
    (count, field) => count + Number(paPlayer[baseField(field)]),
    0,
  );

/**
 * Ships of one type the player owns, squad and base together.
 * @param {PaUsers} paPlayer - The player.
 * @param {ShipField} field - The ship type.
 * @returns {number} Ships of that type in squad plus base.
 */
export const shipTotal = (paPlayer: PaPlayerBase, field: ShipField) =>
  Number(paPlayer[field]) + Number(paPlayer[baseField(field)]);

/** Battle simulation with the ticker's rules (src/data/combat.ts). Pure: runs at build time, in the browser and in tests. */
import {
  ATTACKER_UNITS,
  ATTACKER_VOLLEYS,
  DEFENDER_UNITS,
  DEFENDER_VOLLEYS,
  LAND_SHARE,
  LAND_TYPES,
  MAX_TICKS,
  SALVAGE,
  type AttackerUnit,
  type DefenderUnit,
  type LandType,
} from "../data/combat";
import { formatNumber } from "../data/game";

export type AttackerFleet = Record<AttackerUnit, number>;
export type DefenderFleet = Record<DefenderUnit, number>;
export type Land = Record<LandType, number>;
export type Range = { min: number; max: number };

export interface BattleInput {
  attacker: AttackerFleet;
  defender: DefenderFleet;
  land: Land;
}

export interface TickResult {
  /** Includes the Grabbers that stay behind on the land they claimed. */
  attackerLost: AttackerFleet;
  defenderLost: DefenderFleet;
  /** Grabbers stopped by Medusas. They survive, but claim nothing. */
  blocked: number;
  land: Land;
  /** The ticker adds a small random bonus, so salvage is a range. */
  salvage: { credits: Range; titanium: Range };
}

export interface BattleResult {
  input: BattleInput;
  ticks: TickResult[];
  total: TickResult;
}

const mapKeys = <K extends string>(keys: readonly K[], value: (key: K) => number) =>
  Object.fromEntries(keys.map((key) => [key, value(key)])) as Record<K, number>;

export const sum = (values: Record<string, number>) => Object.values(values).reduce((a, b) => a + b, 0);

const subtract = <K extends string>(from: Record<K, number>, lost: Record<K, number>) =>
  mapKeys(Object.keys(from) as K[], (key) => from[key] - lost[key]);

function captureLand(land: Land, grabbers: number): Land {
  const total = sum(land);
  if (total === 0) return mapKeys(LAND_TYPES, () => 0);
  // Written as the ticker does: another order of operations rounds differently.
  if (grabbers > LAND_SHARE * total) return mapKeys(LAND_TYPES, (type) => Math.floor(land[type] * LAND_SHARE));
  return mapKeys(LAND_TYPES, (type) => Math.floor((land[type] / total) * grabbers));
}

export function resolveTick({ attacker, defender, land }: BattleInput): TickResult {
  const attackers = { ...attacker };
  const defenders = { ...defender };
  const salvage = { credits: { min: 0, max: 0 }, titanium: { min: 0, max: 0 } };

  for (const { shooter, target, power } of DEFENDER_VOLLEYS) {
    const damage = defenders[shooter] * power;
    const before = attackers[target];
    const kills = Math.floor(damage);
    attackers[target] = Math.max(0, before - kills);

    // Salvage counts the damage before rounding, so it can come from a volley that destroys nothing.
    const salvaged = kills <= before ? damage : before;
    const rules = SALVAGE[target];
    if (!rules || salvaged <= 0) continue;
    for (const resource of ["credits", "titanium"] as const) {
      const rule = rules[resource];
      if (!rule) continue;
      salvage[resource].min += salvaged * rule.perUnit + rule.bonus[0];
      salvage[resource].max += salvaged * rule.perUnit + rule.bonus[1];
    }
  }
  for (const { shooter, target, power } of ATTACKER_VOLLEYS) {
    const kills = Math.floor(attacker[shooter as AttackerUnit] * power);
    defenders[target] = Math.max(0, defenders[target] - kills);
  }

  // Every Grabber sent can claim land, even one shot down in this tick.
  const blocked = Math.min(attacker.astropods, defenders.cobras);
  const captured = captureLand(land, attacker.astropods - blocked);

  const attackerLost = subtract(attacker, attackers);
  attackerLost.astropods = Math.min(attacker.astropods, attackerLost.astropods + sum(captured));

  const floor = ({ min, max }: Range) => ({ min: Math.floor(min), max: Math.floor(max) });
  return {
    attackerLost,
    defenderLost: subtract(defender, defenders),
    blocked,
    land: captured,
    salvage: { credits: floor(salvage.credits), titanium: floor(salvage.titanium) },
  };
}

/** What is left on both sides after a tick, ready for the next one. */
export const survivors = (input: BattleInput, tick: TickResult): BattleInput => ({
  attacker: subtract(input.attacker, tick.attackerLost),
  defender: subtract(input.defender, tick.defenderLost),
  land: subtract(input.land, tick.land),
});

export function simulate(input: BattleInput, tickCount: number): BattleResult {
  const ticks: TickResult[] = [];
  let state = input;
  for (let i = 0; i < tickCount; i++) {
    const tick = resolveTick(state);
    ticks.push(tick);
    state = survivors(state, tick);
  }

  const add = (value: (tick: TickResult) => number) => ticks.reduce((total, tick) => total + value(tick), 0);
  const addRange = (resource: "credits" | "titanium") => ({
    min: add((tick) => tick.salvage[resource].min),
    max: add((tick) => tick.salvage[resource].max),
  });
  return {
    input,
    ticks,
    total: {
      attackerLost: mapKeys(ATTACKER_UNITS, (unit) => add((tick) => tick.attackerLost[unit])),
      defenderLost: mapKeys(DEFENDER_UNITS, (unit) => add((tick) => tick.defenderLost[unit])),
      blocked: add((tick) => tick.blocked),
      land: mapKeys(LAND_TYPES, (type) => add((tick) => tick.land[type])),
      salvage: { credits: addRange("credits"), titanium: addRange("titanium") },
    },
  };
}

const formatRange = ({ min, max }: Range) =>
  min === max ? formatNumber(min) : `${formatNumber(min)}–${formatNumber(max)}`;

const plural = (count: number, noun: string) => `${formatNumber(count)} ${noun}${count === 1 ? "" : "s"}`;

/** Every text in the result, by the `data-out` name of its element. */
export function resultTexts({ input, ticks, total }: BattleResult): Record<string, string> {
  const texts: Record<string, string> = {};
  const row = (name: string, before: number, lost: number) => {
    texts[`${name}-before`] = formatNumber(before);
    texts[`${name}-lost`] = formatNumber(lost);
    texts[`${name}-left`] = formatNumber(before - lost);
  };
  for (const unit of ATTACKER_UNITS) row(`a-${unit}`, input.attacker[unit], total.attackerLost[unit]);
  for (const unit of DEFENDER_UNITS) row(`d-${unit}`, input.defender[unit], total.defenderLost[unit]);
  for (const type of LAND_TYPES) row(`land-${type}`, input.land[type], total.land[type]);

  for (let i = 0; i < MAX_TICKS; i++) {
    const tick = ticks[i];
    texts[`t${i}-attacker`] = tick ? formatNumber(sum(tick.attackerLost)) : "";
    texts[`t${i}-defender`] = tick ? formatNumber(sum(tick.defenderLost)) : "";
    texts[`t${i}-blocked`] = tick ? formatNumber(tick.blocked) : "";
    texts[`t${i}-land`] = tick ? formatNumber(sum(tick.land)) : "";
  }

  texts["salvage-credits"] = formatRange(total.salvage.credits);
  texts["salvage-titanium"] = formatRange(total.salvage.titanium);

  const landBefore = sum(input.land);
  texts.summary =
    `After ${plural(ticks.length, "tick")}, the attacker takes ${formatNumber(sum(total.land))} of ${formatNumber(landBefore)} land ` +
    `and loses ${formatNumber(sum(total.attackerLost))} of ${plural(sum(input.attacker), "unit")}. ` +
    `The defender loses ${formatNumber(sum(total.defenderLost))} of ${plural(sum(input.defender), "unit")}.`;
  return texts;
}

export const MAX_COUNT = 9_999_999;

/** A typed count: blank is 0, thousands separators are fine, anything else is null. */
export function parseCount(text: string): number | null {
  const digits = text.replace(/[\s,]/g, "");
  if (digits === "") return 0;
  if (!/^\d+$/.test(digits)) return null;
  const count = Number(digits);
  return count <= MAX_COUNT ? count : null;
}

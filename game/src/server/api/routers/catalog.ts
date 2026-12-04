import { BUILDINGS } from "@/components/features/Construct/constants/BUILDINGS";
import {
  ENERGY,
  ENERGY_PER_SHIP,
} from "@/components/features/Energy/constants/ENERGY";
import { PRODUCTION } from "@/components/features/Production/constants/PRODUCTION";
import { RESEARCH } from "@/components/features/Research/constants/RESEARCH";
import { RESOURCE } from "@/components/features/Resources/constants/RESOURCE";
import { SPYING } from "@/components/features/Spying/constants/SPYING";

/**
 * Server-side price list. The client tables in `components/features/*\/constants`
 * are the single source of truth for what the UI shows; the server reads the same
 * tables so a player can never choose their own cost, ETA or requirement.
 */
export interface CatalogItem {
  crystal: number;
  titanium: number;
  eta: number;
  /** Field that must be finished (=== 1) before this can be ordered */
  requires?: string;
  /** Production only: the ETA field paired with the unit field */
  etaField?: string;
}

type Row = {
  buildingFieldName: string;
  buildingCostCrystal: number;
  buildingCostTitanium: number;
  buildingETA: number;
  buildingRequirement?: string;
  buildingFieldNameETA?: string;
};

const toCatalog = (rows: readonly Row[]) =>
  new Map<string, CatalogItem>(
    rows.map((row) => [
      row.buildingFieldName,
      {
        crystal: row.buildingCostCrystal,
        titanium: row.buildingCostTitanium,
        eta: row.buildingETA,
        requires: row.buildingRequirement,
        etaField: row.buildingFieldNameETA,
      },
    ]),
  );

export const CONSTRUCT_CATALOG = toCatalog(BUILDINGS);
export const RESEARCH_CATALOG = toCatalog(RESEARCH);
export const PRODUCTION_CATALOG = toCatalog(PRODUCTION);
export const LAND_CATALOG = toCatalog(RESOURCE);
/** Scouting (land) and power plants (energy) share the spying mutation */
export const SPYING_CATALOG = toCatalog([...SPYING, ...ENERGY]);

export { ENERGY_PER_SHIP };

/** Upper bound on one order, so totals stay well inside Int and loops stay short */
export const MAX_ORDER = 100_000;

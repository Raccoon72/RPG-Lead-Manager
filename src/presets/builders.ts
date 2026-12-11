import type { InfomediaryType, Univers } from "../schemas/common";
import type { LeadStateInput } from "../schemas/lead-state";
import type { UpyourleadsTenantConfigInput } from "../schemas/upyourleads-config";

/** Aides à l'écriture des presets. Toutes les valeurs restent fournies par l'appelant. */

type WeeklyHoursInput = UpyourleadsTenantConfigInput["concessions"][number]["openingHours"];
type Slot = { open: string; close: string };

export function weeklyHours(weekday: Slot[], saturday: Slot[], sunday: Slot[] = []): WeeklyHoursInput {
  return { MON: weekday, TUE: weekday, WED: weekday, THU: weekday, FRI: weekday, SAT: saturday, SUN: sunday };
}

type MatrixInput = UpyourleadsTenantConfigInput["sufferingMatrix"]["cells"];

/**
 * Produit toutes les cellules Univers × Type d'infomédiaire à partir d'un délai
 * de base par type, d'un multiplicateur par univers et d'un ratio d'évaporation.
 */
export function buildSufferingCells(params: {
  univers: readonly Univers[];
  baseMinutesByType: Partial<Record<InfomediaryType, number>>;
  universMultiplier?: Partial<Record<Univers, number>>;
  evaporationRatio: number;
}): MatrixInput {
  const cells: MatrixInput = [];
  for (const univers of params.univers) {
    for (const [type, base] of Object.entries(params.baseMinutesByType) as [InfomediaryType, number][]) {
      const minutesBeforeSuffering = Math.round(base * (params.universMultiplier?.[univers] ?? 1));
      cells.push({
        univers,
        infomediaryType: type,
        minutesBeforeSuffering,
        minutesBeforeEvaporation: Math.round(minutesBeforeSuffering * params.evaporationRatio),
      });
    }
  }
  return cells;
}

export const NO_CONSENT = {
  telephone: "NON_RENSEIGNE",
  email: "NON_RENSEIGNE",
  sms: "NON_RENSEIGNE",
  courrier: "NON_RENSEIGNE",
} as const;

export const EMPTY_WANTED_VEHICLE: LeadStateInput["wantedVehicle"] = {
  type: null,
  stockReference: null,
  registration: null,
  brand: null,
  model: "",
  trim: "",
  fuel: null,
  gearbox: null,
  mileage: null,
  options: "",
  accessories: "",
  color: "",
  desiredDelay: null,
  firstRegistrationDate: null,
  budgetEur: null,
  vin: null,
  sourceUrl: "",
  adReference: "",
  extraInfo: "",
  otherRequests: "",
};

export const EMPTY_DEMAND: LeadStateInput["demand"] = {
  requestType: null,
  tradeIn: false,
  financing: false,
  saleToDealer: false,
  testDriveRequest: false,
  urgent: false,
  details: "",
};

type ClientInput = LeadStateInput["client"];

export function client(fields: Pick<ClientInput, "univers" | "lastName" | "firstName" | "civility"> & Partial<ClientInput>): ClientInput {
  return {
    receptivity: "NC",
    customerType: "PARTICULIER",
    birthDate: null,
    email: null,
    landlinePhone: null,
    mobilePhone: null,
    preferredContact: "TELEPHONE",
    address: "",
    addressComplement: "",
    postalCode: "",
    city: "",
    source: "",
    subject: "",
    note: "",
    consents: NO_CONSENT,
    dataRetentionOptOut: false,
    ...fields,
  };
}

export const NOT_SUFFERING: LeadStateInput["suffering"] = { active: false, currentType: null, since: null, history: [] };

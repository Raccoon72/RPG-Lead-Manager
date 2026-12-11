/**
 * Rapprochement besoin prospect ↔ faux parc, frais de portage économisés,
 * Priorité Déstockage, transfert de lead et changement de concession.
 */
import type { Fuel, Parc } from "../schemas/common";
import type { LeadState } from "../schemas/lead-state";
import type { UpyourleadsTenantConfig } from "../schemas/upyourleads-config";
import { assertAccessible, iso, withJournal } from "./lead-ops";
import { normalizeBrand, type Gearbox, type SyntheticVehicle } from "./synthetic-stock-generator";

export const DORMANT_DAYS = 180;

export interface VehicleNeed {
  concessionId: string;
  parc: Parc | null;
  brand: string | null;
  model: string | null;
  fuel: Fuel | null;
  gearbox: Gearbox | null;
  budgetEur: number | null;
  maxMileage: number | null;
}

export function needFromLead(lead: LeadState): VehicleNeed {
  const w = lead.wantedVehicle;
  return {
    concessionId: lead.concessionId,
    parc: w.type,
    brand: w.brand,
    model: w.model.trim() || null,
    fuel: w.fuel,
    gearbox: w.gearbox,
    budgetEur: w.budgetEur,
    maxMileage: w.mileage,
  };
}

export interface MatchCandidate {
  vehicle: SyntheticVehicle;
  /** 0-100 sur les critères souples. */
  score: number;
  softMisses: ("BRAND" | "MODEL" | "MILEAGE" | "CONCESSION")[];
  otherConcession: boolean;
}

export interface MatchOptions {
  /** Dépassement de budget toléré (0.1 = +10 %). */
  budgetTolerance?: number;
  limit?: number;
  includeOtherConcessions?: boolean;
  excludeIds?: ReadonlySet<string>;
}

/** Critères durs : parc, énergie, boîte, budget (avec tolérance). */
export function meetsHardCriteria(v: SyntheticVehicle, need: VehicleNeed, budgetTolerance = 0.1): boolean {
  if (need.parc && v.parc !== need.parc) return false;
  if (need.fuel && v.energy !== need.fuel) return false;
  if (need.gearbox && v.gearbox !== need.gearbox) return false;
  if (need.budgetEur !== null && v.priceEur > need.budgetEur * (1 + budgetTolerance)) return false;
  return true;
}

const SOFT_WEIGHTS = { BRAND: 35, MODEL: 30, MILEAGE: 15, CONCESSION: 20 } as const;

export function matchStock(need: VehicleNeed, vehicles: readonly SyntheticVehicle[], options: MatchOptions = {}): MatchCandidate[] {
  const { budgetTolerance = 0.1, limit = 10, includeOtherConcessions = true, excludeIds } = options;
  return vehicles
    .filter((v) => !excludeIds?.has(v.id))
    .filter((v) => includeOtherConcessions || v.concessionId === need.concessionId)
    .filter((v) => meetsHardCriteria(v, need, budgetTolerance))
    .map((v) => {
      const misses: MatchCandidate["softMisses"] = [];
      if (need.brand && normalizeBrand(v.brand) !== normalizeBrand(need.brand)) misses.push("BRAND");
      if (need.model && v.model.toLowerCase() !== need.model.toLowerCase()) misses.push("MODEL");
      if (need.maxMileage !== null && v.mileage > need.maxMileage) misses.push("MILEAGE");
      if (v.concessionId !== need.concessionId) misses.push("CONCESSION");
      const score = 100 - misses.reduce((s, m) => s + SOFT_WEIGHTS[m], 0);
      return { vehicle: v, score, softMisses: misses, otherConcession: v.concessionId !== need.concessionId };
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(b.vehicle.destockingPriority) - Number(a.vehicle.destockingPriority) ||
        b.vehicle.daysInStock - a.vehicle.daysInStock ||
        a.vehicle.id.localeCompare(b.vehicle.id),
    )
    .slice(0, limit);
}

/**
 * Frais financiers stoppés par la vente : portage cumulé (jours × coût/jour)
 * pour un véhicule dormant (> 180 j) ou tagué Priorité Déstockage, sinon 0.
 */
export function carryingCostSaved(v: SyntheticVehicle, dailyCostEur: number): number {
  return v.daysInStock > DORMANT_DAYS || v.destockingPriority ? v.daysInStock * dailyCostEur : 0;
}

export function isEligibleForDestockingPriority(v: SyntheticVehicle): boolean {
  return v.daysInStock > DORMANT_DAYS && v.associatedLeadsCount === 0;
}

/** Action encadrant « 🔥 Priorité Déstockage » : limitée aux véhicules > 180 j sans lead. */
export function setDestockingPriority(
  vehicles: readonly SyntheticVehicle[],
  ids: readonly string[],
  value = true,
): { vehicles: SyntheticVehicle[]; rejectedIds: string[] } {
  const wanted = new Set(ids);
  const rejectedIds: string[] = [];
  const out = vehicles.map((v) => {
    if (!wanted.has(v.id)) return v;
    if (value && !isEligibleForDestockingPriority(v)) {
      rejectedIds.push(v.id);
      return v;
    }
    return { ...v, destockingPriority: value };
  });
  for (const id of wanted) if (!vehicles.some((v) => v.id === id)) rejectedIds.push(id);
  return { vehicles: out, rejectedIds };
}

export type SelectVehicleResult =
  | {
      outcome: "MATCHED";
      lead: LeadState;
      vehicles: SyntheticVehicle[];
      carryingCostSavedEur: number;
      /** Le véhicule est dans une autre concession : proposer « Changer de concession ». */
      requiresConcessionChange: boolean;
    }
  | {
      outcome: "JUST_SOLD";
      lead: LeadState;
      vehicles: SyntheticVehicle[];
      /** Rebond stock : alternatives compatibles. */
      alternatives: MatchCandidate[];
    };

/** Le vendeur rattache un véhicule du parc via « Parcourir le stock ». */
export function selectVehicleForLead(
  lead: LeadState,
  vehicles: readonly SyntheticVehicle[],
  vehicleId: string,
  ctx: { dailyCarryingCostEur: number; nowMs: number; memberId: string },
): SelectVehicleResult {
  assertAccessible(lead);
  const vehicle = vehicles.find((v) => v.id === vehicleId);
  if (!vehicle) throw new Error(`Véhicule inconnu : ${vehicleId}`);
  const at = iso(ctx.nowMs);
  const actor = { kind: "USER" as const, memberId: ctx.memberId };

  if (vehicle.isJustSoldTrap) {
    const alternatives = matchStock({ ...needFromLead(lead), brand: vehicle.brand, model: null }, vehicles, {
      excludeIds: new Set(vehicles.filter((v) => v.isJustSoldTrap).map((v) => v.id)),
      limit: 5,
    });
    const next = withJournal(lead, { at, actor, kind: "COMMENT", title: "VÉHICULE VENDU CE MATIN", comment: `${vehicle.brand} ${vehicle.model} (${vehicle.reference}) n'est plus disponible`, suffering: false });
    return { outcome: "JUST_SOLD", lead: next, vehicles: [...vehicles], alternatives };
  }

  const updated = vehicles.map((v) => (v.id === vehicleId ? { ...v, associatedLeadsCount: v.associatedLeadsCount + 1 } : v));
  let next: LeadState = {
    ...lead,
    wantedVehicle: {
      ...lead.wantedVehicle,
      type: vehicle.parc,
      stockReference: vehicle.reference,
      registration: vehicle.registration,
      brand: vehicle.brand,
      model: vehicle.model,
      fuel: vehicle.energy,
      gearbox: vehicle.gearbox,
      mileage: vehicle.mileage,
    },
  };
  next = withJournal(next, { at, actor, kind: "COMMENT", title: "VÉHICULE ASSOCIÉ", comment: `${vehicle.brand} ${vehicle.model} (${vehicle.reference})`, suffering: false });
  return {
    outcome: "MATCHED",
    lead: next,
    vehicles: updated,
    carryingCostSavedEur: carryingCostSaved(vehicle, ctx.dailyCarryingCostEur),
    requiresConcessionChange: vehicle.concessionId !== lead.concessionId,
  };
}

/* -------------------------------------------------------------------------- */
/* Transfert et changement de concession                                      */
/* -------------------------------------------------------------------------- */

/** « Changer de concession » : le lead quitte le vendeur et rejoint l'autre site. */
export function changeConcession(
  lead: LeadState,
  targetConcessionId: string,
  ctx: { config: UpyourleadsTenantConfig; nowMs: number; memberId: string },
): LeadState {
  assertAccessible(lead);
  const target = ctx.config.concessions.find((c) => c.id === targetConcessionId);
  if (!target) throw new Error(`Concession inconnue : ${targetConcessionId}`);
  if (target.id === lead.concessionId) throw new Error("Le lead est déjà dans cette concession");
  if (!target.openUnivers.includes(lead.client.univers)) throw new Error(`${target.label} n'ouvre pas l'univers ${lead.client.univers}`);
  return withJournal(
    { ...lead, concessionId: target.id, assignedMemberId: null },
    { at: iso(ctx.nowMs), actor: { kind: "USER", memberId: ctx.memberId }, kind: "CONCESSION_CHANGED", title: "CHANGEMENT DE CONCESSION", comment: target.label, suffering: false },
  );
}

/** « Transférer le lead et le rappel » vers un collègue de la même concession. */
export function transferLead(
  lead: LeadState,
  toMemberId: string,
  ctx: { config: UpyourleadsTenantConfig; nowMs: number; memberId: string; withCallback: boolean },
): LeadState {
  assertAccessible(lead);
  const member = ctx.config.team.find((m) => m.id === toMemberId);
  if (!member) throw new Error(`Membre inconnu : ${toMemberId}`);
  if (member.absent) throw new Error(`${member.displayName} est absent`);
  if (!member.concessionIds.includes(lead.concessionId)) throw new Error("Autre concession : utilisez « Changer de concession »");
  if (!member.univers.includes(lead.client.univers)) throw new Error(`${member.displayName} ne traite pas l'univers ${lead.client.univers}`);
  const callbacks = ctx.withCallback ? lead.callbacks.map((c) => (c.status === "PLANIFIE" ? { ...c, createdBy: toMemberId } : c)) : lead.callbacks;
  return withJournal(
    { ...lead, assignedMemberId: toMemberId, callbacks },
    {
      at: iso(ctx.nowMs),
      actor: { kind: "USER", memberId: ctx.memberId },
      kind: "TRANSFER",
      title: ctx.withCallback ? "TRANSFERT DU LEAD ET DU RAPPEL" : "TRANSFERT DU LEAD",
      comment: member.displayName,
      suffering: false,
    },
  );
}

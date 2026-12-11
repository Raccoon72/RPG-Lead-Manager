/**
 * Agrégation temps réel des tableaux Encadrant (Reporting > Performance
 * concession) et de la Rue Multi-Couloirs. Toutes les durées de prise en
 * charge sont en minutes calendaires.
 */
import type { SufferingType, Univers } from "../schemas/common";
import type { LeadState } from "../schemas/lead-state";
import type { TeamMember, TeamRole, UpyourleadsTenantConfig } from "../schemas/upyourleads-config";
import { MINUTE_MS } from "./clock-and-schedule";
import { areCoordinatesMasked, isOpenLead } from "./lead-ops";
import { computeStockStatistics, type StockStatsRow, type SyntheticVehicle } from "./synthetic-stock-generator";

/* -------------------------------------------------------------------------- */
/* Filtres                                                                    */
/* -------------------------------------------------------------------------- */

/** Switch « Cible des leads » : Tous les leads | Leads concession | Leads cellule eSeller. */
export type LeadTarget = "ALL" | "CONCESSION" | "ESELLER";

export interface ReportingFilter {
  concessionIds?: readonly string[];
  memberIds?: readonly string[];
  univers?: readonly Univers[];
  target?: LeadTarget;
  /** Fenêtre sur la date de réception. */
  fromMs?: number;
  toMs?: number;
}

export function isEsellerLead(lead: LeadState, team: readonly TeamMember[]): boolean {
  const owner = team.find((m) => m.id === lead.assignedMemberId);
  return owner?.role === "ESELLER";
}

export function filterLeads(leads: readonly LeadState[], team: readonly TeamMember[], f: ReportingFilter = {}): LeadState[] {
  return leads.filter((l) => {
    const received = Date.parse(l.receivedAt);
    if (f.concessionIds && !f.concessionIds.includes(l.concessionId)) return false;
    if (f.memberIds && (!l.assignedMemberId || !f.memberIds.includes(l.assignedMemberId))) return false;
    if (f.univers && !f.univers.includes(l.client.univers)) return false;
    if (f.fromMs !== undefined && received < f.fromMs) return false;
    if (f.toMs !== undefined && received > f.toMs) return false;
    if (f.target === "ESELLER" && !isEsellerLead(l, team)) return false;
    if (f.target === "CONCESSION" && isEsellerLead(l, team)) return false;
    return true;
  });
}

/* -------------------------------------------------------------------------- */
/* KPIs                                                                       */
/* -------------------------------------------------------------------------- */

export const pct = (part: number, total: number) => (total === 0 ? 0 : Math.round((part / total) * 1000) / 10);

export interface LeadKpis {
  nbLeads: number;
  success: number;
  failure: number;
  closed: number;
  closingRate: number;
  /** Temps moyen de prise en charge (minutes). */
  tpecMinutes: number;
  sufferingRate: number;
  transfers: number;
  transfersSucceededRate: number;
  utilisationRate: number;
  activeToDate: number;
  sufferingToDate: number;
}

const isTransfer = (e: LeadState["journal"][number]) => e.kind === "TRANSFER" && e.title.startsWith("TRANSFERT");

/** Un transfert abouti est suivi d'une action d'un utilisateur. */
function transferOutcomes(lead: LeadState): { total: number; succeeded: number } {
  const transfers = lead.journal.filter(isTransfer);
  const succeeded = transfers.filter((t) => lead.journal.some((e) => e.actor.kind === "USER" && Date.parse(e.at) > Date.parse(t.at) && !isTransfer(e))).length;
  return { total: transfers.length, succeeded };
}

export function computeKpis(leads: readonly LeadState[]): LeadKpis {
  const handled = leads.filter((l) => l.firstHandledAt);
  const tpec = handled.reduce((s, l) => s + (Date.parse(l.firstHandledAt!) - Date.parse(l.receivedAt)) / MINUTE_MS, 0);
  const success = leads.filter((l) => l.status === "CLOS_SUCCES").length;
  const failure = leads.filter((l) => l.status === "CLOS_ECHEC").length;
  const transfers = leads.map(transferOutcomes).reduce((a, b) => ({ total: a.total + b.total, succeeded: a.succeeded + b.succeeded }), { total: 0, succeeded: 0 });
  return {
    nbLeads: leads.length,
    success,
    failure,
    closed: success + failure,
    closingRate: pct(success, leads.length),
    tpecMinutes: handled.length === 0 ? 0 : Math.round(tpec / handled.length),
    sufferingRate: pct(leads.filter((l) => l.suffering.history.length > 0).length, leads.length),
    transfers: transfers.total,
    transfersSucceededRate: pct(transfers.succeeded, transfers.total),
    utilisationRate: pct(leads.filter((l) => l.journal.some((e) => e.actor.kind === "USER")).length, leads.length),
    activeToDate: leads.filter(isOpenLead).length,
    sufferingToDate: leads.filter((l) => isOpenLead(l) && l.suffering.active).length,
  };
}

export interface ConcessionRow extends LeadKpis {
  concessionId: string;
  label: string;
}

export function performanceConcessions(leads: readonly LeadState[], config: UpyourleadsTenantConfig, f: ReportingFilter = {}): { total: LeadKpis; rows: ConcessionRow[] } {
  const scoped = filterLeads(leads, config.team, f);
  const rows = config.concessions
    .filter((c) => !f.concessionIds || f.concessionIds.includes(c.id))
    .map((c) => ({ concessionId: c.id, label: c.label, ...computeKpis(scoped.filter((l) => l.concessionId === c.id)) }));
  return { total: computeKpis(scoped), rows };
}

export interface MemberRow extends LeadKpis {
  memberId: string;
  displayName: string;
  profile: TeamRole;
}

export function performanceIndividuelle(leads: readonly LeadState[], config: UpyourleadsTenantConfig, f: ReportingFilter = {}): { total: LeadKpis; rows: MemberRow[] } {
  const scoped = filterLeads(leads, config.team, f);
  const rows = config.team
    .filter((m) => !f.memberIds || f.memberIds.includes(m.id))
    .map((m) => ({ memberId: m.id, displayName: m.displayName, profile: m.role, ...computeKpis(scoped.filter((l) => l.assignedMemberId === m.id)) }));
  return { total: computeKpis(scoped), rows };
}

/* -------------------------------------------------------------------------- */
/* Performance individuelle - Souffrance                                      */
/* -------------------------------------------------------------------------- */

export interface SufferingRow {
  memberId: string;
  displayName: string;
  profile: TeamRole;
  assignments: number;
  transfers: number;
  byType: Record<SufferingType, number>;
  total: number;
  /** % des leads affectés passés au moins une fois en souffrance. */
  rate: number;
}

const EMPTY_TYPES = (): Record<SufferingType, number> => ({ CLASSIQUE: 0, SVI: 0, SUR_RAPPEL: 0, SUR_RDV: 0, PROPOSITION: 0 });

export function sufferingByMember(leads: readonly LeadState[], config: UpyourleadsTenantConfig, f: ReportingFilter = {}): SufferingRow[] {
  const scoped = filterLeads(leads, config.team, f);
  return config.team.map((m) => {
    const assigned = scoped.filter((l) => l.assignedMemberId === m.id);
    const byType = EMPTY_TYPES();
    for (const l of assigned) for (const h of l.suffering.history) byType[h.type] += 1;
    const transfers = scoped.reduce((s, l) => s + l.journal.filter((e) => isTransfer(e) && e.actor.kind === "USER" && e.actor.memberId === m.id).length, 0);
    return {
      memberId: m.id,
      displayName: m.displayName,
      profile: m.role,
      assignments: assigned.length,
      transfers,
      byType,
      total: Object.values(byType).reduce((a, b) => a + b, 0),
      rate: pct(assigned.filter((l) => l.suffering.history.length > 0).length, assigned.length),
    };
  });
}

/* -------------------------------------------------------------------------- */
/* Prise en charge des leads                                                  */
/* -------------------------------------------------------------------------- */

export interface TakeoverBuckets {
  count: number;
  lt30: number;
  lt60: number;
  lt120: number;
  over120: number;
}

function buckets(leads: readonly LeadState[], nowMs: number): TakeoverBuckets {
  const delays = leads
    .map((l) => (l.firstHandledAt ? Date.parse(l.firstHandledAt) : isOpenLead(l) && nowMs - Date.parse(l.receivedAt) > 120 * MINUTE_MS ? nowMs : null))
    .map((end, i) => (end === null ? null : (end - Date.parse(leads[i]!.receivedAt)) / MINUTE_MS))
    .filter((d): d is number => d !== null);
  const n = delays.length;
  return {
    count: n,
    lt30: pct(delays.filter((d) => d < 30).length, n),
    lt60: pct(delays.filter((d) => d >= 30 && d < 60).length, n),
    lt120: pct(delays.filter((d) => d >= 60 && d < 120).length, n),
    over120: pct(delays.filter((d) => d >= 120).length, n),
  };
}

/** « % de prise en charge des leads Appels » et « … Autres canaux ». Les leads non pris en charge depuis plus de 2 h comptent en « +2h ». */
export function takeoverDelays(leads: readonly LeadState[], nowMs: number): { calls: TakeoverBuckets; otherChannels: TakeoverBuckets } {
  return {
    calls: buckets(leads.filter((l) => l.channel === "TELEPHONE"), nowMs),
    otherChannels: buckets(leads.filter((l) => l.channel !== "TELEPHONE"), nowMs),
  };
}

/* -------------------------------------------------------------------------- */
/* Traitement des SVI                                                         */
/* -------------------------------------------------------------------------- */

export interface SviTreatment {
  /** Leads d'infomédiaires rattachés à un SVI. */
  total: number;
  /** Ouverts, coordonnées encore masquées (client jamais joint via le SVI). */
  masked: number;
  maskedInSuffering: number;
  unlocked: number;
  unlockRate: number;
}

export function sviTreatment(leads: readonly LeadState[]): SviTreatment {
  const svi = leads.filter((l) => l.svi);
  const masked = svi.filter((l) => !l.svi!.coordinatesUnlocked && isOpenLead(l));
  const unlocked = svi.filter((l) => l.svi!.coordinatesUnlocked).length;
  return {
    total: svi.length,
    masked: masked.length,
    maskedInSuffering: masked.filter((l) => l.suffering.active).length,
    unlocked,
    unlockRate: pct(unlocked, svi.length),
  };
}

export interface EmilyTreatment {
  /** Leads créés par E-MILY sur des appels non décrochés. */
  total: number;
  qualified: number;
  handled: number;
  treatmentRate: number;
}

export function emilyTreatment(leads: readonly LeadState[]): EmilyTreatment {
  const emily = leads.filter((l) => l.emily);
  const handled = emily.filter((l) => l.firstHandledAt).length;
  return { total: emily.length, qualified: emily.filter((l) => l.emily!.qualified).length, handled, treatmentRate: pct(handled, emily.length) };
}

/* -------------------------------------------------------------------------- */
/* Performance des stocks                                                     */
/* -------------------------------------------------------------------------- */

export interface StockFilter {
  concessionIds?: readonly string[];
  brands?: readonly string[];
  energies?: readonly SyntheticVehicle["energy"][];
}

export function stockPerformance(vehicles: readonly SyntheticVehicle[], f: StockFilter = {}): { stats: StockStatsRow[]; rows: SyntheticVehicle[]; destockingCandidates: number } {
  const rows = vehicles
    .filter((v) => (!f.concessionIds || f.concessionIds.includes(v.concessionId)) && (!f.brands || f.brands.includes(v.brand)) && (!f.energies || f.energies.includes(v.energy)))
    .sort((a, b) => b.daysInStock - a.daysInStock || a.id.localeCompare(b.id));
  return { stats: computeStockStatistics(rows), rows, destockingCandidates: rows.filter((v) => v.daysInStock > 180 && v.associatedLeadsCount === 0).length };
}

/* -------------------------------------------------------------------------- */
/* Rue Multi-Couloirs (vue Encadrant)                                         */
/* -------------------------------------------------------------------------- */

export interface StreetCorridor {
  id: string;
  kind: "SELLER" | "POOL" | "SVI";
  label: string;
  leadIds: number[];
  atRisk: number;
}

export function streetCorridors(leads: readonly LeadState[], config: UpyourleadsTenantConfig): StreetCorridor[] {
  const open = leads.filter(isOpenLead);
  const make = (id: string, kind: StreetCorridor["kind"], label: string, list: LeadState[]): StreetCorridor => ({
    id,
    kind,
    label,
    leadIds: list.map((l) => l.id),
    atRisk: list.filter((l) => l.pedestrian.lane === "ORANGE" || l.pedestrian.lane === "RED").length,
  });
  const unassigned = open.filter((l) => l.assignedMemberId === null);
  return [
    make("SVI", "SVI", "SVI (coordonnées masquées)", unassigned.filter(areCoordinatesMasked)),
    make("POOL", "POOL", "Piscine", unassigned.filter((l) => !areCoordinatesMasked(l))),
    ...config.team.map((m) => make(m.id, "SELLER", m.displayName, open.filter((l) => l.assignedMemberId === m.id))),
  ];
}

/** Tableau de bord Encadrant complet. */
export function buildSupervisionReport(
  leads: readonly LeadState[],
  vehicles: readonly SyntheticVehicle[],
  config: UpyourleadsTenantConfig,
  nowMs: number,
  f: ReportingFilter = {},
) {
  const scoped = filterLeads(leads, config.team, f);
  return {
    concessions: performanceConcessions(leads, config, f),
    individuals: performanceIndividuelle(leads, config, f),
    suffering: sufferingByMember(leads, config, f),
    takeover: takeoverDelays(scoped, nowMs),
    svi: sviTreatment(scoped),
    emily: emilyTreatment(scoped),
    stock: stockPerformance(vehicles, { concessionIds: f.concessionIds }),
    corridors: streetCorridors(scoped, config),
  };
}

/**
 * Bots vendeurs du mode Encadrant. Chaque tour, un bot propose des actions selon
 * son archétype ; l'intensité (réduite par le coaching) dose le biais, le switch
 * Piscine et le tag Priorité Déstockage modifient le comportement en direct.
 */
import type { BotArchetype } from "../schemas/common";
import type { LeadState } from "../schemas/lead-state";
import type { TeamMember, UpyourleadsTenantConfig } from "../schemas/upyourleads-config";
import { DAY_MS, nextOpeningAt } from "./clock-and-schedule";
import { areCoordinatesMasked, concessionOf, recordContactAttempt, scheduleFutureTask } from "./infomediary-street";
import { applyLeadAction, closeLead, type ComplianceResult } from "./journey-compliance";
import { iso, isOpenLead, withJournal } from "./lead-ops";
import type { Rng } from "./random";
import { matchStock, needFromLead, selectVehicleForLead } from "./stock-matcher";
import type { SyntheticVehicle } from "./synthetic-stock-generator";

export type BotAction =
  | { type: "PICK_FROM_POOL"; memberId: string; leadId: number }
  | { type: "CALL"; memberId: string; leadId: number }
  | { type: "SCHEDULE_CALLBACK"; memberId: string; leadId: number; dueMs: number }
  | { type: "MATCH_STOCK"; memberId: string; leadId: number; vehicleId: string }
  | { type: "CLOSE_SUCCESS"; memberId: string; leadId: number; skipProtocol: boolean }
  | { type: "IDLE"; memberId: string; reason: "ABSENT" | "OVERWHELMED" | "NOTHING_TO_DO" };

export interface BotContext {
  config: UpyourleadsTenantConfig;
  nowMs: number;
  leads: readonly LeadState[];
  vehicles: readonly SyntheticVehicle[];
  rng: Rng;
}

/** Capacité de portefeuille au-delà de laquelle un bot ne pioche plus. */
export const PORTFOLIO_CAPACITY = 6;

/** Comportement joué ce tour-ci : le biais s'exprime avec une probabilité = intensité. */
export function effectiveBehavior(member: TeamMember, rng: Rng): BotArchetype | null {
  if (!member.bot) return null;
  if (member.bot.archetype === "DILIGENT") return "DILIGENT";
  return rng.next() < member.bot.intensity ? member.bot.archetype : "DILIGENT";
}

/** Coaching encadrant : réduit le biais du bot (0 = corrigé). */
export function coachBot(member: TeamMember, amount = 0.35): TeamMember {
  if (!member.bot) throw new Error(`${member.displayName} n'est pas un bot`);
  return { ...member, bot: { ...member.bot, intensity: Math.max(0, member.bot.intensity - amount) } };
}

/** Switch Piscine « Afficher les informations du véhicule… leads non affectés ». */
export function setPoolVehicleInfo(config: UpyourleadsTenantConfig, concessionId: string, value: boolean): UpyourleadsTenantConfig {
  concessionOf(config, concessionId);
  return {
    ...config,
    concessions: config.concessions.map((c) => (c.id === concessionId ? { ...c, pool: { ...c.pool, showVehicleInfoOnUnassignedLeads: value } } : c)),
  };
}

const byAge = (a: LeadState, b: LeadState) => Date.parse(a.receivedAt) - Date.parse(b.receivedAt) || a.id - b.id;

/** Valeur perçue d'un lead quand ses infos véhicule sont visibles (écrémage). */
export function perceivedValue(lead: LeadState): number {
  const w = lead.wantedVehicle;
  return (w.type === "VN" ? 30_000 : 0) + (w.budgetEur ?? 0) + (w.brand ? 5_000 : 0) + (lead.client.receptivity === "HOT" ? 10_000 : 0);
}

function poolFor(member: TeamMember, ctx: BotContext): LeadState[] {
  return ctx.leads
    .filter((l) => isOpenLead(l) && l.assignedMemberId === null && member.concessionIds.includes(l.concessionId) && member.univers.includes(l.client.univers))
    .filter((l) => concessionOf(ctx.config, l.concessionId).pool.enabled)
    .sort(byAge);
}

function dueAfter(ctx: BotContext, lead: LeadState, delayMs: number): number {
  const hours = concessionOf(ctx.config, lead.concessionId).openingHours;
  return nextOpeningAt(hours, ctx.nowMs + delayMs, ctx.config.timezone) ?? ctx.nowMs + delayMs;
}

/** Actions proposées par un bot pour ce tour (aucune mutation). */
export function planBotTurn(member: TeamMember, ctx: BotContext): BotAction[] {
  const behavior = effectiveBehavior(member, ctx.rng);
  if (!behavior) return [];
  const memberId = member.id;
  if (member.absent) return [{ type: "IDLE", memberId, reason: "ABSENT" }];

  const mine = ctx.leads.filter((l) => isOpenLead(l) && l.assignedMemberId === memberId).sort(byAge);
  const pool = poolFor(member, ctx);
  const actions: BotAction[] = [];

  if (behavior === "OVERWHELMED" && mine.length > 2) return [{ type: "IDLE", memberId, reason: "OVERWHELMED" }];

  // 1. Pioche dans la piscine.
  const picks = behavior === "FOLLOWUP_HOARDER" ? 2 : behavior === "OVERWHELMED" ? 0 : 1;
  if (mine.length < PORTFOLIO_CAPACITY && pool.length > 0 && picks > 0) {
    let candidates = pool;
    if (behavior === "CHERRY_PICKER") {
      const visible = pool.filter((l) => concessionOf(ctx.config, l.concessionId).pool.showVehicleInfoOnUnassignedLeads);
      // Infos véhicule visibles : il écrème ; sinon il ne peut plus choisir et prend le plus ancien.
      if (visible.length > 0) candidates = [...visible].sort((a, b) => perceivedValue(b) - perceivedValue(a) || byAge(a, b)).filter((l) => perceivedValue(l) >= 30_000);
    }
    for (const l of candidates.slice(0, picks)) actions.push({ type: "PICK_FROM_POOL", memberId, leadId: l.id });
  }

  // 2. Traitement du portefeuille.
  const untreated = mine.find((l) => !l.firstHandledAt);
  const target = untreated ?? mine[0];
  if (!target) return actions.length > 0 ? actions : [{ type: "IDLE", memberId, reason: "NOTHING_TO_DO" }];

  if (behavior === "FOLLOWUP_HOARDER") {
    if (!target.callbacks.some((c) => c.status === "PLANIFIE" && Date.parse(c.dueAt) > ctx.nowMs)) {
      actions.push({ type: "SCHEDULE_CALLBACK", memberId, leadId: target.id, dueMs: dueAfter(ctx, target, 7 * DAY_MS) });
    }
    return actions;
  }

  if (untreated) {
    actions.push({ type: "CALL", memberId, leadId: untreated.id });
    if (behavior !== "OVERWHELMED") actions.push({ type: "SCHEDULE_CALLBACK", memberId, leadId: untreated.id, dueMs: dueAfter(ctx, untreated, DAY_MS) });
    return actions;
  }

  if (!target.wantedVehicle.stockReference && target.wantedVehicle.type) {
    const best = matchStock(needFromLead(target), ctx.vehicles.filter((v) => !v.isJustSoldTrap), { limit: 1 })[0];
    const blind = behavior === "STOCK_BLIND" && !best?.vehicle.destockingPriority;
    if (best && !blind) actions.push({ type: "MATCH_STOCK", memberId, leadId: target.id, vehicleId: best.vehicle.id });
    return actions;
  }

  if (target.wantedVehicle.stockReference && target.client.receptivity === "HOT") {
    actions.push({ type: "CLOSE_SUCCESS", memberId, leadId: target.id, skipProtocol: behavior === "PROTOCOL_SKIPPER" });
  }
  return actions;
}

export interface BotTurnOutcome {
  leads: LeadState[];
  vehicles: SyntheticVehicle[];
  applied: BotAction[];
  compliance: { memberId: string; leadId: number; result: ComplianceResult }[];
  carryingCostSavedEur: number;
}

/** Applique les actions des bots via les mêmes fonctions que le joueur. */
export function applyBotActions(actions: readonly BotAction[], ctx: BotContext): BotTurnOutcome {
  let leads = [...ctx.leads];
  let vehicles = [...ctx.vehicles];
  const applied: BotAction[] = [];
  const compliance: BotTurnOutcome["compliance"] = [];
  let carryingCostSavedEur = 0;
  const at = iso(ctx.nowMs);

  const update = (leadId: number, fn: (l: LeadState) => LeadState | null) => {
    const idx = leads.findIndex((l) => l.id === leadId);
    const current = idx >= 0 ? leads[idx]! : undefined;
    if (!current || !isOpenLead(current)) return false;
    const next = fn(current);
    if (!next) return false;
    leads = leads.map((l, i) => (i === idx ? next : l));
    return true;
  };

  for (const a of actions) {
    let ok = false;
    switch (a.type) {
      case "PICK_FROM_POOL":
        ok = update(a.leadId, (l) =>
          l.assignedMemberId === null
            ? withJournal({ ...l, assignedMemberId: a.memberId }, { at, actor: { kind: "USER", memberId: a.memberId }, kind: "TRANSFER", title: "AFFECTATION DEPUIS LA PISCINE", comment: null, suffering: false })
            : null,
        );
        break;
      case "CALL":
        ok = update(a.leadId, (l) => recordContactAttempt(l, { at, channel: "APPEL", outcome: "JOINT", viaSvi: areCoordinatesMasked(l) }, a.memberId));
        break;
      case "SCHEDULE_CALLBACK":
        ok = update(a.leadId, (l) => scheduleFutureTask(l, { kind: "CALLBACK", id: `bot-${a.leadId}-${ctx.nowMs}`, dueMs: a.dueMs, memberId: a.memberId, comment: "" }, { config: ctx.config, nowMs: ctx.nowMs }).lead);
        break;
      case "MATCH_STOCK":
        ok = update(a.leadId, (l) => {
          const r = selectVehicleForLead(l, vehicles, a.vehicleId, { dailyCarryingCostEur: ctx.config.syntheticStock.dailyCarryingCostEur, nowMs: ctx.nowMs, memberId: a.memberId });
          vehicles = r.vehicles;
          if (r.outcome === "MATCHED") carryingCostSavedEur += r.carryingCostSavedEur;
          return r.lead;
        });
        break;
      case "CLOSE_SUCCESS":
        ok = update(a.leadId, (l) => {
          const prepared = a.skipProtocol ? l : applyLeadAction(applyLeadAction(l, "SEND_PRESENTATION_VIDEO", { nowMs: ctx.nowMs, memberId: a.memberId }), "PUSH_EXTERNAL_CRM", { nowMs: ctx.nowMs, memberId: a.memberId });
          const r = closeLead(prepared, "CLOSE_SUCCESS", { config: ctx.config, nowMs: ctx.nowMs, memberId: a.memberId, enforce: !a.skipProtocol });
          compliance.push({ memberId: a.memberId, leadId: a.leadId, result: r.compliance });
          return r.closed ? r.lead : null;
        });
        break;
      case "IDLE":
        ok = true;
        break;
    }
    if (ok) applied.push(a);
  }
  return { leads, vehicles, applied, compliance, carryingCostSavedEur };
}

/** Un tour complet de toute l'équipe virtuelle (bots uniquement). */
export function runBotsTurn(team: readonly TeamMember[], ctx: BotContext): BotTurnOutcome {
  let state: BotTurnOutcome = { leads: [...ctx.leads], vehicles: [...ctx.vehicles], applied: [], compliance: [], carryingCostSavedEur: 0 };
  for (const member of team) {
    if (!member.bot) continue;
    const turnCtx = { ...ctx, leads: state.leads, vehicles: state.vehicles };
    const out = applyBotActions(planBotTurn(member, turnCtx), turnCtx);
    state = {
      leads: out.leads,
      vehicles: out.vehicles,
      applied: [...state.applied, ...out.applied],
      compliance: [...state.compliance, ...out.compliance],
      carryingCostSavedEur: state.carryingCostSavedEur + out.carryingCostSavedEur,
    };
  }
  return state;
}

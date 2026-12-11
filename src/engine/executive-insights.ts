/**
 * Métriques du Rapport Direction calculées à partir des TelemetryEvent :
 * Matrice 2×2 (Savoir-Faire Digital × Maîtrise Upyourleads), conformité
 * donneurs d'ordres par univers, ROI et axes de coaching 1-to-1.
 */
import type { CoachingSkill } from "../schemas/dialogue";
import type { SufferingType, Univers } from "../schemas/common";
import type { TelemetryEvent, UpyourleadsTenantConfig } from "../schemas/upyourleads-config";
import { dedupeEvents, groupByPlayer } from "./telemetry";

export interface PlayerMetrics {
  playerId: string;
  sessions: number;
  leadsOpened: number;
  callbacks: number;
  appointments: number;
  appointmentCollisions: number;
  receptivitySets: number;
  callsResolved: number;
  callsToAppointment: number;
  bestPostureCalls: number;
  voicemailCalls: number;
  sufferings: Record<SufferingType, number>;
  evaporations: number;
  stockMatches: number;
  carryingCostSavedEur: number;
  riskyTemptations: number;
  controlledBreaks: number;
  journeyChecks: number;
  journeyPassed: number;
}

/** Posture recommandée par archétype (issue de src/presets/dialogues.ts). */
export type BestPostures = Readonly<Record<string, string>>;

export function computePlayerMetrics(playerId: string, events: readonly TelemetryEvent[], best: BestPostures): PlayerMetrics {
  const m: PlayerMetrics = {
    playerId,
    sessions: 0,
    leadsOpened: 0,
    callbacks: 0,
    appointments: 0,
    appointmentCollisions: 0,
    receptivitySets: 0,
    callsResolved: 0,
    callsToAppointment: 0,
    bestPostureCalls: 0,
    voicemailCalls: 0,
    sufferings: { CLASSIQUE: 0, SVI: 0, SUR_RAPPEL: 0, SUR_RDV: 0, PROPOSITION: 0 },
    evaporations: 0,
    stockMatches: 0,
    carryingCostSavedEur: 0,
    riskyTemptations: 0,
    controlledBreaks: 0,
    journeyChecks: 0,
    journeyPassed: 0,
  };
  for (const e of events) {
    switch (e.type) {
      case "SESSION_STARTED": m.sessions++; break;
      case "LEAD_OPENED": m.leadsOpened++; break;
      case "CALLBACK_SCHEDULED": m.callbacks++; break;
      case "APPOINTMENT_SCHEDULED": m.appointments++; if (e.collision) m.appointmentCollisions++; break;
      case "RECEPTIVITY_SET": m.receptivitySets++; break;
      case "CALL_RESOLVED":
        m.callsResolved++;
        if (e.outcome === "RDV") m.callsToAppointment++;
        if (e.outcome === "MESSAGERIE") m.voicemailCalls++;
        if (e.postureId !== null && best[e.archetypeId] === e.postureId) m.bestPostureCalls++;
        break;
      case "LEAD_SUFFERING": m.sufferings[e.sufferingType]++; break;
      case "LEAD_EVAPORATED": m.evaporations++; break;
      case "STOCK_MATCHED": m.stockMatches++; m.carryingCostSavedEur += e.carryingCostSavedEur; break;
      case "TEMPTATION_TAKEN": if (e.leadsAtRisk === 0) m.controlledBreaks++; else m.riskyTemptations++; break;
      case "JOURNEY_CHECK": m.journeyChecks++; if (e.passed) m.journeyPassed++; break;
      default: break;
    }
  }
  return m;
}

const ratio = (a: number, b: number) => (b === 0 ? 0 : Math.min(1, a / b));
const round = (v: number) => Math.round(Math.min(100, Math.max(0, v)));
const totalSufferings = (m: PlayerMetrics) => Object.values(m.sufferings).reduce((a, b) => a + b, 0);

/** Savoir-Faire Digital : transformer en RDV, choisir la bonne posture, rebondir sur le stock. */
export function salesSkillScore(m: PlayerMetrics): number {
  const live = m.callsResolved - m.voicemailCalls;
  return round(100 * (0.5 * ratio(m.callsToAppointment, live) + 0.25 * ratio(m.bestPostureCalls, live) + 0.25 * ratio(m.stockMatches, Math.max(1, m.leadsOpened / 3))));
}

/** Maîtrise Upyourleads : conformité, discipline d'agenda, zéro souffrance, qualification. */
export function toolMasteryScore(m: PlayerMetrics): number {
  const opened = Math.max(1, m.leadsOpened);
  const compliance = m.journeyChecks === 0 ? 0.5 : m.journeyPassed / m.journeyChecks;
  const agenda = ratio(m.callbacks + m.appointments - m.appointmentCollisions, opened);
  const hygiene = 1 - ratio(totalSufferings(m) + 2 * m.evaporations, opened);
  return round(100 * (0.35 * compliance + 0.25 * agenda + 0.25 * hygiene + 0.15 * ratio(m.receptivitySets, opened)));
}

export type Quadrant = "CHAMPION" | "VENDEUR_A_OUTILLER" | "OUTIL_SANS_VENTE" | "PRIORITE_COACHING";

/** Matrice 2×2 : Savoir-Faire Digital (vente) × Maîtrise Upyourleads (outil), seuil 50. */
export function quadrantOf(sales: number, tool: number): Quadrant {
  if (sales >= 50) return tool >= 50 ? "CHAMPION" : "VENDEUR_A_OUTILLER";
  return tool >= 50 ? "OUTIL_SANS_VENTE" : "PRIORITE_COACHING";
}

export interface ComplianceByUnivers {
  univers: Univers;
  checks: number;
  passed: number;
  rate: number;
}

export function complianceByUnivers(events: readonly TelemetryEvent[]): ComplianceByUnivers[] {
  const acc = new Map<Univers, { checks: number; passed: number }>();
  for (const e of events) {
    if (e.type !== "JOURNEY_CHECK") continue;
    const cur = acc.get(e.univers) ?? { checks: 0, passed: 0 };
    acc.set(e.univers, { checks: cur.checks + 1, passed: cur.passed + (e.passed ? 1 : 0) });
  }
  return [...acc.entries()]
    .map(([univers, v]) => ({ univers, ...v, rate: Math.round((v.passed / v.checks) * 1000) / 10 }))
    .sort((a, b) => a.univers.localeCompare(b.univers));
}

export interface RoiSummary {
  appointments: number;
  projectedSales: number;
  leadMarginEur: number;
  evaporations: number;
  lostMarginEur: number;
  stockSavingsEur: number;
  netImpactEur: number;
}

export function computeRoi(events: readonly TelemetryEvent[], roi: UpyourleadsTenantConfig["roi"]): RoiSummary {
  const appointments = events.filter((e) => e.type === "APPOINTMENT_SCHEDULED").length;
  const evaporations = events.filter((e) => e.type === "LEAD_EVAPORATED").length;
  const stockSavingsEur = events.reduce((s, e) => s + (e.type === "STOCK_MATCHED" ? e.carryingCostSavedEur : 0), 0);
  const projectedSales = appointments * roi.appointmentToSaleRate;
  const leadMarginEur = Math.round(projectedSales * roi.averageMarginPerSaleEur);
  const lostMarginEur = Math.round(evaporations * roi.appointmentToSaleRate * roi.averageMarginPerSaleEur);
  return {
    appointments,
    projectedSales: Math.round(projectedSales * 10) / 10,
    leadMarginEur,
    evaporations,
    lostMarginEur,
    stockSavingsEur,
    netImpactEur: leadMarginEur + stockSavingsEur - lostMarginEur,
  };
}

export interface CoachingAxis {
  skill: CoachingSkill;
  severity: number;
  evidence: string;
}

/** Jusqu'à 3 axes de coaching, du plus au moins urgent. */
export function coachingAxes(m: PlayerMetrics): CoachingAxis[] {
  const axes: CoachingAxis[] = [];
  const live = m.callsResolved - m.voicemailCalls;
  if (live > 0 && ratio(m.callsToAppointment, live) < 0.5) {
    axes.push({ skill: "VENDRE_LE_RDV", severity: 1 - ratio(m.callsToAppointment, live), evidence: `${m.callsToAppointment} RDV sur ${live} appels décrochés` });
  }
  if (m.leadsOpened >= 3 && m.stockMatches === 0) axes.push({ skill: "REBOND_STOCK", severity: 0.7, evidence: `Aucun véhicule du stock proposé sur ${m.leadsOpened} leads` });
  const agendaIssues = m.sufferings.SUR_RAPPEL + m.sufferings.SUR_RDV + m.appointmentCollisions;
  if (agendaIssues > 0) axes.push({ skill: "DISCIPLINE_AGENDA", severity: Math.min(1, 0.3 + 0.2 * agendaIssues), evidence: `${agendaIssues} rappels/RDV non tenus ou en collision` });
  if (m.journeyChecks > m.journeyPassed) {
    axes.push({ skill: "PROTOCOLE_DONNEUR_ORDRES", severity: 1 - m.journeyPassed / m.journeyChecks, evidence: `${m.journeyChecks - m.journeyPassed} clôtures non conformes sur ${m.journeyChecks}` });
  }
  if (m.voicemailCalls > 0 && m.sufferings.CLASSIQUE + m.evaporations > 0) {
    axes.push({ skill: "PERSEVERANCE_OMNICANALE", severity: 0.6, evidence: `${m.voicemailCalls} messageries, ${m.evaporations} leads évaporés` });
  }
  if (m.evaporations > 0 || m.riskyTemptations > 1) {
    axes.push({ skill: "ECOUTE_ACTIVE", severity: Math.min(1, 0.2 * m.evaporations + 0.1 * m.riskyTemptations), evidence: `${m.riskyTemptations} pauses prises avec des leads en péril` });
  }
  return axes.sort((a, b) => b.severity - a.severity || a.skill.localeCompare(b.skill)).slice(0, 3);
}

export interface PlayerIdentity {
  playerId: string;
  displayName: string;
  concessionId: string;
}

export interface ExecutiveReport {
  adoption: { invitedPlayers: number; activePlayers: number; sessions: number; adoptionRate: number };
  matrix: { playerId: string; displayName: string; concessionId: string; sales: number; tool: number; quadrant: Quadrant }[];
  complianceByUnivers: ComplianceByUnivers[];
  roi: RoiSummary;
  coaching: { playerId: string; displayName: string; axes: CoachingAxis[] }[];
}

const pseudonym = (i: number) => `Collaborateur ${String.fromCharCode(65 + (i % 26))}${i >= 26 ? Math.floor(i / 26) : ""}`;

export function buildExecutiveReport(
  rawEvents: readonly TelemetryEvent[],
  ctx: { config: UpyourleadsTenantConfig; players: readonly PlayerIdentity[]; bestPostures: BestPostures; concessionIds?: readonly string[]; anonymize?: boolean },
): ExecutiveReport {
  const players = ctx.players.filter((p) => !ctx.concessionIds || ctx.concessionIds.includes(p.concessionId));
  const ids = new Set(players.map((p) => p.playerId));
  const events = dedupeEvents(rawEvents).filter((e) => ids.has(e.playerId));
  const byPlayer = groupByPlayer(events);
  const anonymize = ctx.anonymize ?? ctx.config.report.anonymizeExecutiveReport;
  const name = (p: PlayerIdentity, i: number) => (anonymize ? pseudonym(i) : p.displayName);

  const metrics = players.map((p) => computePlayerMetrics(p.playerId, byPlayer.get(p.playerId) ?? [], ctx.bestPostures));
  const active = metrics.filter((m) => m.sessions > 0);
  return {
    adoption: {
      invitedPlayers: players.length,
      activePlayers: active.length,
      sessions: metrics.reduce((s, m) => s + m.sessions, 0),
      adoptionRate: players.length === 0 ? 0 : Math.round((active.length / players.length) * 1000) / 10,
    },
    matrix: players.map((p, i) => {
      const sales = salesSkillScore(metrics[i]!);
      const tool = toolMasteryScore(metrics[i]!);
      return { playerId: p.playerId, displayName: name(p, i), concessionId: p.concessionId, sales, tool, quadrant: quadrantOf(sales, tool) };
    }),
    complianceByUnivers: complianceByUnivers(events),
    roi: computeRoi(events, ctx.config.roi),
    coaching: players.map((p, i) => ({ playerId: p.playerId, displayName: name(p, i), axes: coachingAxes(metrics[i]!) })),
  };
}

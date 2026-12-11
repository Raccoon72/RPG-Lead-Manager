import { describe, expect, it } from "vitest";
import type { TelemetryEvent } from "../../schemas/upyourleads-config";
import {
  buildExecutiveReport,
  coachingAxes,
  complianceByUnivers,
  computePlayerMetrics,
  computeRoi,
  quadrantOf,
  salesSkillScore,
  toolMasteryScore,
} from "../executive-insights";
import { createTelemetryQueue, recordEvent, type TelemetryPayload } from "../telemetry";
import { config } from "./fixtures";
import { uuid } from "./telemetry.test";

const cfg = config();
const BEST = { "reprise-surevaluee": "expertise-sur-place", "chasseur-de-remise": "valeur-et-rdv" };
let counter = 1000;

function events(playerId: string, payloads: TelemetryPayload[]): TelemetryEvent[] {
  let q = createTelemetryQueue({ tenantSlug: "plaque-paca", cohortId: uuid(1), playerId, sessionId: uuid(3) });
  payloads.forEach((p, i) => (q = recordEvent(q, p, { eventId: uuid(counter++), occurredAtMs: i * 1000, simulatedAtMs: i * 60_000 }).queue));
  return q.pending;
}

const champion: TelemetryPayload[] = [
  { type: "SESSION_STARTED", presetId: "plaque-paca-detox", role: "VENDEUR" },
  ...[1, 2, 3].map((leadId) => ({ type: "LEAD_OPENED" as const, leadId })),
  ...[1, 2, 3].map((leadId) => ({ type: "RECEPTIVITY_SET" as const, leadId, receptivity: "HOT" as const })),
  { type: "CALL_RESOLVED", leadId: 1, archetypeId: "reprise-surevaluee", postureId: "expertise-sur-place", outcome: "RDV" },
  { type: "CALL_RESOLVED", leadId: 2, archetypeId: "chasseur-de-remise", postureId: "valeur-et-rdv", outcome: "RDV" },
  { type: "APPOINTMENT_SCHEDULED", leadId: 1, at: "2026-03-11T10:00:00+01:00", appointmentType: "SUR_PLACE", collision: false },
  { type: "APPOINTMENT_SCHEDULED", leadId: 2, at: "2026-03-11T11:00:00+01:00", appointmentType: "SUR_PLACE", collision: false },
  { type: "CALLBACK_SCHEDULED", leadId: 3, dueAt: "2026-03-11T14:00:00+01:00" },
  { type: "STOCK_MATCHED", leadId: 1, vehicleId: "v1", daysInStock: 250, destockingPriority: true, carryingCostSavedEur: 3000 },
  { type: "JOURNEY_CHECK", leadId: 1, univers: "VO", attempted: "CLOSE_SUCCESS", passed: true, missing: [] },
  { type: "TEMPTATION_TAKEN", temptation: "CAFE", simulatedMinutesLost: 15, composureDelta: 25, leadsAtRisk: 0 },
];

const struggling: TelemetryPayload[] = [
  { type: "SESSION_STARTED", presetId: "plaque-paca-detox", role: "VENDEUR" },
  ...[1, 2, 3, 4].map((leadId) => ({ type: "LEAD_OPENED" as const, leadId })),
  { type: "CALL_RESOLVED", leadId: 1, archetypeId: "reprise-surevaluee", postureId: "chiffre-telephone", outcome: "PERTE" },
  { type: "CALL_RESOLVED", leadId: 2, archetypeId: "repondeur", postureId: null, outcome: "MESSAGERIE" },
  { type: "APPOINTMENT_SCHEDULED", leadId: 3, at: "2026-03-11T10:00:00+01:00", appointmentType: "SUR_PLACE", collision: true },
  { type: "LEAD_SUFFERING", leadId: 4, sufferingType: "SUR_RAPPEL" },
  { type: "LEAD_SUFFERING", leadId: 2, sufferingType: "CLASSIQUE" },
  { type: "LEAD_EVAPORATED", leadId: 2, infomediaryId: "leboncoin" },
  { type: "JOURNEY_CHECK", leadId: 1, univers: "VN", attempted: "CLOSE_SUCCESS", passed: false, missing: ["EXTERNAL_CRM_PUSH"] },
  { type: "TEMPTATION_TAKEN", temptation: "SMARTPHONE", simulatedMinutesLost: 10, composureDelta: 8, leadsAtRisk: 2 },
  { type: "TEMPTATION_TAKEN", temptation: "PARC_VO", simulatedMinutesLost: 30, composureDelta: 12, leadsAtRisk: 3 },
  { type: "SESSION_PAUSED", reason: "CLIENT_IN_HALL" },
];

const A = uuid(500);
const B = uuid(501);
const C = uuid(502);
const all = [...events(A, champion), ...events(B, struggling)];

describe("métriques joueur", () => {
  it("agrège les événements utiles", () => {
    const m = computePlayerMetrics(A, all.filter((e) => e.playerId === A), BEST);
    expect(m).toMatchObject({ sessions: 1, leadsOpened: 3, callsToAppointment: 2, bestPostureCalls: 2, stockMatches: 1, carryingCostSavedEur: 3000, controlledBreaks: 1, journeyPassed: 1 });
    const s = computePlayerMetrics(B, all.filter((e) => e.playerId === B), BEST);
    expect(s).toMatchObject({ voicemailCalls: 1, appointmentCollisions: 1, evaporations: 1, riskyTemptations: 2, sufferings: { SUR_RAPPEL: 1, CLASSIQUE: 1 } });
  });

  it("place le champion et le joueur en difficulté dans la matrice 2×2", () => {
    const a = computePlayerMetrics(A, all.filter((e) => e.playerId === A), BEST);
    const b = computePlayerMetrics(B, all.filter((e) => e.playerId === B), BEST);
    expect(quadrantOf(salesSkillScore(a), toolMasteryScore(a))).toBe("CHAMPION");
    expect(quadrantOf(salesSkillScore(b), toolMasteryScore(b))).toBe("PRIORITE_COACHING");
    expect(quadrantOf(80, 20)).toBe("VENDEUR_A_OUTILLER");
    expect(quadrantOf(20, 80)).toBe("OUTIL_SANS_VENTE");
    const empty = computePlayerMetrics(C, [], BEST);
    expect(salesSkillScore(empty)).toBe(0);
    expect(toolMasteryScore(empty)).toBe(Math.round(100 * (0.35 * 0.5 + 0.25)));
  });
});

describe("conformité, ROI et coaching", () => {
  it("calcule la conformité par univers", () => {
    expect(complianceByUnivers(all)).toEqual([
      { univers: "VN", checks: 1, passed: 0, rate: 0 },
      { univers: "VO", checks: 1, passed: 1, rate: 100 },
    ]);
  });

  it("chiffre le ROI à partir des hypothèses du tenant", () => {
    expect(computeRoi(all, cfg.roi)).toEqual({
      appointments: 3,
      projectedSales: 0.9,
      leadMarginEur: 1080,
      evaporations: 1,
      lostMarginEur: 360,
      stockSavingsEur: 3000,
      netImpactEur: 3720,
    });
  });

  it("propose au plus 3 axes, triés par urgence", () => {
    const b = computePlayerMetrics(B, all.filter((e) => e.playerId === B), BEST);
    const axes = coachingAxes(b);
    expect(axes).toHaveLength(3);
    // Égalités de sévérité départagées par ordre alphabétique (déterministe) : REBOND_STOCK (0,7) sort du top 3.
    expect(axes.map((a) => [a.skill, a.severity])).toEqual([
      ["PROTOCOLE_DONNEUR_ORDRES", 1],
      ["VENDRE_LE_RDV", 1],
      ["DISCIPLINE_AGENDA", 0.7],
    ]);
    expect(coachingAxes(computePlayerMetrics(A, all.filter((e) => e.playerId === A), BEST))).toEqual([]);
    const agenda = { ...b, callsResolved: 0, voicemailCalls: 0, journeyChecks: 0, journeyPassed: 0, leadsOpened: 0 };
    expect(coachingAxes(agenda).map((a) => a.skill)).toEqual(["DISCIPLINE_AGENDA", "ECOUTE_ACTIVE"]);
    const omni = { ...agenda, voicemailCalls: 2, callsResolved: 2, sufferings: { ...agenda.sufferings, CLASSIQUE: 1 } };
    expect(coachingAxes(omni).map((a) => a.skill)).toContain("PERSEVERANCE_OMNICANALE");
  });
});

describe("rapport Direction", () => {
  const players = [
    { playerId: A, displayName: "Alice", concessionId: "peugeot-orange" },
    { playerId: B, displayName: "Bruno", concessionId: "citroen-grasse" },
    { playerId: C, displayName: "Chloé", concessionId: "citroen-grasse" },
  ];

  it("anonymise par défaut (RGPD/CSE) et mesure l'adoption", () => {
    const r = buildExecutiveReport([...all, all[0]!], { config: cfg, players, bestPostures: BEST });
    expect(r.adoption).toEqual({ invitedPlayers: 3, activePlayers: 2, sessions: 2, adoptionRate: 66.7 });
    expect(r.matrix.map((x) => x.displayName)).toEqual(["Collaborateur A", "Collaborateur B", "Collaborateur C"]);
    expect(r.matrix[0]!.quadrant).toBe("CHAMPION");
    expect(r.coaching[1]!.axes.length).toBe(3);
  });

  it("filtre par site et peut afficher les noms", () => {
    const r = buildExecutiveReport(all, { config: cfg, players, bestPostures: BEST, concessionIds: ["citroen-grasse"], anonymize: false });
    expect(r.matrix.map((x) => x.displayName)).toEqual(["Bruno", "Chloé"]);
    expect(r.roi.stockSavingsEur).toBe(0);
    expect(buildExecutiveReport([], { config: cfg, players: [], bestPostures: BEST }).adoption.adoptionRate).toBe(0);
  });
});

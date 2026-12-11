/**
 * Conformité au parcours donneur d'ordres (MandatedCustomerJourney) de l'univers
 * du lead, évaluée au moment d'une clôture, et actions du menu « Action sur le lead ».
 */
import type { Univers } from "../schemas/common";
import type { LeadState } from "../schemas/lead-state";
import type { MandatedCustomerJourney, RequiredLeadField, UpyourleadsTenantConfig } from "../schemas/upyourleads-config";
import { transitionSuffering } from "./infomediary-street";
import { areCoordinatesMasked, assertAccessible, iso, markHandled, withJournal } from "./lead-ops";

export type ClosureAttempt = "CLOSE_SUCCESS" | "CLOSE_FAILURE";

export interface ComplianceCheck {
  id: string;
  passed: boolean;
}

export interface ComplianceResult {
  univers: Univers;
  attempted: ClosureAttempt;
  passed: boolean;
  checks: ComplianceCheck[];
  missing: string[];
}

const filled = (v: unknown) => v !== null && v !== undefined && v !== "";

/** Un booléen Oui/Non est toujours renseigné ; la réceptivité NC ne compte pas. */
export const FIELD_CHECKS: Readonly<Record<RequiredLeadField, (l: LeadState) => boolean>> = {
  "client.receptivity": (l) => l.client.receptivity !== "NC",
  "client.civility": (l) => l.client.civility !== "NC",
  "client.lastName": (l) => filled(l.client.lastName.trim()),
  "client.firstName": (l) => filled(l.client.firstName.trim()),
  "client.email": (l) => filled(l.client.email),
  "client.mobilePhone": (l) => filled(l.client.mobilePhone),
  "client.postalCode": (l) => filled(l.client.postalCode.trim()),
  "client.consents": (l) => Object.values(l.client.consents).every((c) => c !== "NON_RENSEIGNE"),
  "demand.requestType": (l) => filled(l.demand.requestType),
  "demand.tradeIn": () => true,
  "demand.financing": () => true,
  "demand.testDrive": () => true,
  "demand.details": (l) => filled(l.demand.details.trim()),
  "wantedVehicle.stockReference": (l) => filled(l.wantedVehicle.stockReference),
  "wantedVehicle.brand": (l) => filled(l.wantedVehicle.brand),
  "wantedVehicle.model": (l) => filled(l.wantedVehicle.model.trim()),
  "wantedVehicle.budgetEur": (l) => filled(l.wantedVehicle.budgetEur),
  "tradeIn.brand": (l) => !l.demand.tradeIn || filled(l.tradeIn?.brand),
  "tradeIn.model": (l) => !l.demand.tradeIn || filled(l.tradeIn?.model.trim()),
  "tradeIn.mileage": (l) => !l.demand.tradeIn || filled(l.tradeIn?.mileage),
  "tradeIn.estimateEur": (l) => !l.demand.tradeIn || filled(l.tradeIn?.estimateEur),
};

const hasJournal = (l: LeadState, kind: LeadState["journal"][number]["kind"]) => l.journal.some((e) => e.kind === kind);

export function journeyFor(config: UpyourleadsTenantConfig, univers: Univers): MandatedCustomerJourney | undefined {
  return config.orderGiverJourneys.find((j) => j.univers === univers);
}

export function evaluateJourney(lead: LeadState, journey: MandatedCustomerJourney | undefined, attempted: ClosureAttempt): ComplianceResult {
  const checks: ComplianceCheck[] = [];
  if (journey) {
    for (const field of journey.requiredFields) checks.push({ id: `FIELD:${field}`, passed: FIELD_CHECKS[field](lead) });
    if (attempted === "CLOSE_SUCCESS") {
      if (journey.requireTestDriveProposal) checks.push({ id: "TEST_DRIVE_PROPOSED", passed: lead.demand.testDriveRequest });
      if (journey.requirePresentationVideo) checks.push({ id: "PRESENTATION_VIDEO_SENT", passed: hasJournal(lead, "PRESENTATION_VIDEO_SENT") });
      if (journey.requireTradeInFormWhenTradeIn && lead.demand.tradeIn) checks.push({ id: "TRADE_IN_FORM_SENT", passed: hasJournal(lead, "TRADE_IN_FORM_SENT") });
      if (journey.requireExternalCrmPushBeforeSuccess) checks.push({ id: "EXTERNAL_CRM_PUSH", passed: lead.externalCrmPush !== null });
    } else {
      checks.push({ id: `MIN_ATTEMPTS:${journey.minAttemptsBeforeFailure}`, passed: lead.contactAttempts.length >= journey.minAttemptsBeforeFailure });
    }
  }
  const missing = checks.filter((c) => !c.passed).map((c) => c.id);
  return { univers: lead.client.univers, attempted, passed: missing.length === 0, checks, missing };
}

/** Clôture : bloquée tant que le parcours n'est pas conforme (sauf `enforce: false`). */
export function closeLead(
  lead: LeadState,
  attempted: ClosureAttempt,
  ctx: { config: UpyourleadsTenantConfig; nowMs: number; memberId: string; enforce?: boolean },
): { lead: LeadState; compliance: ComplianceResult; closed: boolean } {
  assertAccessible(lead);
  const compliance = evaluateJourney(lead, journeyFor(ctx.config, lead.client.univers), attempted);
  if (!compliance.passed && ctx.enforce !== false) return { lead, compliance, closed: false };
  const success = attempted === "CLOSE_SUCCESS";
  let next: LeadState = markHandled(lead, ctx.nowMs);
  next = {
    ...next,
    status: success ? "CLOS_SUCCES" : "CLOS_ECHEC",
    suffering: transitionSuffering(next.suffering, null, ctx.nowMs),
    pedestrian: { ...next.pedestrian, lane: "CONVERTED", waitingRoomUntil: null, sufferingBadge: false },
  };
  next = withJournal(next, {
    at: iso(ctx.nowMs),
    actor: { kind: "USER", memberId: ctx.memberId },
    kind: success ? "CLOSED_SUCCESS" : "CLOSED_FAILURE",
    title: success ? "CLÔTURE EN SUCCÈS" : "CLÔTURE EN ÉCHEC",
    comment: compliance.passed ? null : `Parcours non conforme : ${compliance.missing.join(", ")}`,
    suffering: false,
  });
  return { lead: next, compliance, closed: true };
}

export type MenuAction = "PROPOSAL_SENT" | "PUSH_EXTERNAL_CRM" | "NEW_MESSAGE" | "SEND_PRESENTATION_VIDEO" | "SEND_TRADE_IN_FORM";

const ACTION_JOURNAL: Record<MenuAction, { kind: LeadState["journal"][number]["kind"]; title: string }> = {
  PROPOSAL_SENT: { kind: "PROPOSAL_SENT", title: "PROPOSITION ENVOYÉE" },
  PUSH_EXTERNAL_CRM: { kind: "EXTERNAL_CRM_PUSH", title: "CRÉATION DANS LE CRM EXTERNE" },
  NEW_MESSAGE: { kind: "MESSAGE_SENT", title: "NOUVEAU MESSAGE" },
  SEND_PRESENTATION_VIDEO: { kind: "PRESENTATION_VIDEO_SENT", title: "VIDÉO DE PRÉSENTATION ENVOYÉE" },
  SEND_TRADE_IN_FORM: { kind: "TRADE_IN_FORM_SENT", title: "FORMULAIRE DE REPRISE ENVOYÉ" },
};

/** Actions du menu « Action sur le lead » hors transfert / concession / clôture. */
export function applyLeadAction(lead: LeadState, action: MenuAction, ctx: { nowMs: number; memberId: string; externalId?: string }): LeadState {
  assertAccessible(lead);
  const at = iso(ctx.nowMs);
  let next = markHandled(lead, ctx.nowMs);
  if (action === "PROPOSAL_SENT") next = { ...next, status: "EN_ATTENTE_RETOUR_PROPOSITION" };
  if (action === "PUSH_EXTERNAL_CRM") next = { ...next, externalCrmPush: { at, externalId: ctx.externalId ?? `EXT-${lead.id}` } };
  if (action === "NEW_MESSAGE" && areCoordinatesMasked(lead)) throw new Error("Coordonnées masquées : contactez le client via le SVI");
  if (action === "NEW_MESSAGE") next = { ...next, contactAttempts: [...next.contactAttempts, { at, channel: "MESSAGE", outcome: "ENVOYE", viaSvi: false }] };
  const j = ACTION_JOURNAL[action];
  return withJournal(next, { at, actor: { kind: "USER", memberId: ctx.memberId }, kind: j.kind, title: j.title, comment: null, suffering: false });
}

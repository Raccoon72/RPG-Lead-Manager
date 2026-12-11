import { describe, expect, it } from "vitest";
import { LeadStateSchema, type LeadState } from "../../schemas/lead-state";
import { applyLeadAction, closeLead, evaluateJourney, FIELD_CHECKS, journeyFor } from "../journey-compliance";
import { config, lead, t } from "./fixtures";

const cfg = config();
const NOW = t("2026-03-10T11:00:00+01:00");
const ctx = { config: cfg, nowMs: NOW, memberId: "thomas-girard" };
const vnLead = () => lead(3950155); // VN Carpentras

function compliantVn(): LeadState {
  let l = vnLead();
  l = { ...l, client: { ...l.client, receptivity: "HOT", civility: "MONSIEUR" } };
  return applyLeadAction(l, "PUSH_EXTERNAL_CRM", { nowMs: NOW, memberId: "thomas-girard", externalId: "CF-1" });
}

describe("évaluation du parcours", () => {
  it("liste les manques d'un VN : civilité, essai, push CRM", () => {
    const l = { ...vnLead(), client: { ...vnLead().client, civility: "NC" as const }, demand: { ...vnLead().demand, testDriveRequest: false } };
    const r = evaluateJourney(l, journeyFor(cfg, "VN"), "CLOSE_SUCCESS");
    expect(r.passed).toBe(false);
    expect(r.missing).toEqual(["FIELD:client.civility", "TEST_DRIVE_PROPOSED", "EXTERNAL_CRM_PUSH"]);
  });

  it("valide un VN complet", () => {
    expect(evaluateJourney(compliantVn(), journeyFor(cfg, "VN"), "CLOSE_SUCCESS")).toMatchObject({ passed: true, missing: [] });
  });

  it("exige vidéo et formulaire de reprise en VO", () => {
    let l = lead(3918279); // VO, reprise = oui
    l = { ...l, client: { ...l.client, receptivity: "WARM" }, wantedVehicle: { ...l.wantedVehicle, stockReference: "REF-1" } };
    expect(evaluateJourney(l, journeyFor(cfg, "VO"), "CLOSE_SUCCESS").missing).toEqual(["PRESENTATION_VIDEO_SENT", "TRADE_IN_FORM_SENT"]);
    l = applyLeadAction(l, "SEND_PRESENTATION_VIDEO", { nowMs: NOW, memberId: "karim-belaid" });
    l = applyLeadAction(l, "SEND_TRADE_IN_FORM", { nowMs: NOW, memberId: "karim-belaid" });
    expect(evaluateJourney(l, journeyFor(cfg, "VO"), "CLOSE_SUCCESS").passed).toBe(true);
  });

  it("exige le nombre minimum de tentatives avant un échec", () => {
    let l = compliantVn();
    expect(evaluateJourney(l, journeyFor(cfg, "VN"), "CLOSE_FAILURE").missing).toEqual(["MIN_ATTEMPTS:3"]);
    for (let i = 0; i < 2; i++) l = applyLeadAction(l, "NEW_MESSAGE", { nowMs: NOW, memberId: "thomas-girard" });
    expect(evaluateJourney(l, journeyFor(cfg, "VN"), "CLOSE_FAILURE").passed).toBe(true);
  });

  it("refuse un message sur un lead aux coordonnées masquées", () => {
    expect(() => applyLeadAction(lead(3950112), "NEW_MESSAGE", { nowMs: NOW, memberId: "nadia-roux" })).toThrow(/via le SVI/);
  });

  it("passe sans parcours pour l'univers", () => {
    expect(evaluateJourney(vnLead(), undefined, "CLOSE_SUCCESS")).toMatchObject({ passed: true, checks: [] });
    expect(journeyFor(cfg, "ATELIER")).toBeUndefined();
  });

  it("vérifie chaque champ obligatoire possible", () => {
    const anonymous = lead(3950112);
    const empty = { ...anonymous, client: { ...anonymous.client, lastName: "", firstName: "", email: null, postalCode: "", city: "" } };
    const full: LeadState = {
      ...lead(3918279),
      client: { ...lead(3918279).client, receptivity: "HOT", consents: { telephone: "OUI", email: "OUI", sms: "NON", courrier: "NON" } },
      demand: { ...lead(3918279).demand, requestType: "ACHAT_VEHICULE", details: "x" },
      wantedVehicle: { ...lead(3918279).wantedVehicle, stockReference: "R", brand: "PEUGEOT", model: "208", budgetEur: 1 },
      tradeIn: { ...lead(3918279).tradeIn!, estimateEur: 5000 },
    };
    for (const [field, check] of Object.entries(FIELD_CHECKS)) {
      expect(check(full), field).toBe(true);
      if (!["demand.tradeIn", "demand.financing", "demand.testDrive", "tradeIn.brand", "tradeIn.model", "tradeIn.mileage", "tradeIn.estimateEur", "client.mobilePhone"].includes(field)) {
        expect(check(empty), field).toBe(false);
      }
    }
    expect(FIELD_CHECKS["tradeIn.brand"]({ ...full, tradeIn: null })).toBe(false);
  });
});

describe("clôture", () => {
  it("bloque une clôture non conforme", () => {
    const r = closeLead(vnLead(), "CLOSE_SUCCESS", ctx);
    expect(r.closed).toBe(false);
    expect(r.lead).toEqual(vnLead());
  });

  it("clôture en succès un lead conforme", () => {
    const r = closeLead(compliantVn(), "CLOSE_SUCCESS", ctx);
    expect(r.closed).toBe(true);
    expect(r.lead).toMatchObject({ status: "CLOS_SUCCES", pedestrian: { lane: "CONVERTED" } });
    expect(r.lead.journal[0]).toMatchObject({ kind: "CLOSED_SUCCESS", comment: null });
    expect(LeadStateSchema.safeParse(r.lead).success).toBe(true);
  });

  it("peut forcer la clôture en traçant la non-conformité", () => {
    const r = closeLead(lead(3893498), "CLOSE_FAILURE", { ...ctx, enforce: false });
    expect(r.closed).toBe(true);
    expect(r.lead.status).toBe("CLOS_ECHEC");
    expect(r.lead.suffering.active).toBe(false);
    expect(r.lead.journal[0]!.comment).toMatch(/non conforme/);
  });
});

describe("actions du menu", () => {
  it("proposition envoyée et push CRM", () => {
    const p = applyLeadAction(lead(3950140), "PROPOSAL_SENT", { nowMs: NOW, memberId: "julien-peyre" });
    expect(p.status).toBe("EN_ATTENTE_RETOUR_PROPOSITION");
    expect(p.firstHandledAt).not.toBeNull();
    expect(applyLeadAction(lead(3950140), "PUSH_EXTERNAL_CRM", { nowMs: NOW, memberId: "x" }).externalCrmPush!.externalId).toBe("EXT-3950140");
  });
});

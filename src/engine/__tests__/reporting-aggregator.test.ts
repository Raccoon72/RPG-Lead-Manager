import { describe, expect, it } from "vitest";
import type { LeadState } from "../../schemas/lead-state";
import { transferLead } from "../stock-matcher";
import { applyLeadAction } from "../journey-compliance";
import { generateSyntheticStock } from "../synthetic-stock-generator";
import {
  buildSupervisionReport,
  computeKpis,
  filterLeads,
  isEsellerLead,
  pct,
  performanceConcessions,
  performanceIndividuelle,
  stockPerformance,
  streetCorridors,
  sufferingByMember,
  sviTreatment,
  emilyTreatment,
  takeoverDelays,
} from "../reporting-aggregator";
import { config, lead, leads, t } from "./fixtures";

const cfg = config();
const NOW = t("2026-03-10T11:00:00+01:00");
const all = leads();

describe("filtres", () => {
  it("filtre par concession, vendeur, univers, dates et cible eSeller", () => {
    expect(filterLeads(all, cfg.team, { concessionIds: ["citroen-grasse"] }).map((l) => l.id)).toEqual([3918279, 3918434]);
    expect(filterLeads(all, cfg.team, { memberIds: ["thomas-girard"] }).map((l) => l.id)).toEqual([3950155]);
    expect(filterLeads(all, cfg.team, { univers: ["VN"] }).map((l) => l.id)).toEqual([3950155]);
    expect(filterLeads(all, cfg.team, { fromMs: t("2026-03-10T00:00:00+01:00"), toMs: t("2026-03-10T10:30:00+01:00") }).map((l) => l.id)).toEqual([3918434, 3950112]);
    const eseller = { ...lead(3950140), assignedMemberId: "ines-morel" };
    expect(isEsellerLead(eseller, cfg.team)).toBe(true);
    expect(isEsellerLead(lead(3950112), cfg.team)).toBe(false);
    expect(filterLeads([...all, { ...eseller, id: 1 }], cfg.team, { target: "ESELLER" }).map((l) => l.id)).toEqual([1]);
    expect(filterLeads([...all, { ...eseller, id: 1 }], cfg.team, { target: "CONCESSION" })).toHaveLength(6);
  });
});

describe("KPIs", () => {
  it("calcule les cartes turquoise sur le preset PACA", () => {
    expect(computeKpis(all)).toEqual({
      nbLeads: 6,
      success: 0,
      failure: 0,
      closed: 0,
      closingRate: 0,
      tpecMinutes: Math.round((1158 + 82 + 18) / 3),
      sufferingRate: 66.7,
      transfers: 0,
      transfersSucceededRate: 0,
      utilisationRate: 50,
      activeToDate: 6,
      sufferingToDate: 4,
    });
    expect(computeKpis([])).toMatchObject({ nbLeads: 0, tpecMinutes: 0, closingRate: 0 });
    expect(pct(1, 3)).toBe(33.3);
  });

  it("compte succès, échecs et transferts aboutis", () => {
    const ctx = { config: cfg, nowMs: NOW, memberId: "yann-legoff", withCallback: false };
    const transferred = transferLead(lead(3950140), "marc-vidal", ctx);
    const followed = applyLeadAction(transferred, "NEW_MESSAGE", { nowMs: NOW + 60_000, memberId: "marc-vidal" });
    const k = computeKpis([followed, transferLead(lead(3893498), "marc-vidal", ctx), { ...lead(3950155), status: "CLOS_SUCCES" }, { ...lead(3918434), status: "CLOS_ECHEC" }]);
    expect(k).toMatchObject({ success: 1, failure: 1, closed: 2, closingRate: 25, transfers: 2, transfersSucceededRate: 50, activeToDate: 2 });
  });

  it("ventile par concession et par vendeur", () => {
    const c = performanceConcessions(all, cfg);
    expect(c.rows.map((r) => [r.concessionId, r.nbLeads])).toEqual([["citroen-grasse", 2], ["peugeot-carpentras", 2], ["peugeot-orange", 2]]);
    expect(performanceConcessions(all, cfg, { concessionIds: ["peugeot-orange"] }).rows).toHaveLength(1);
    const i = performanceIndividuelle(all, cfg);
    expect(i.rows.find((r) => r.memberId === "karim-belaid")).toMatchObject({ nbLeads: 2, profile: "VENDEUR", sufferingToDate: 2 });
    expect(performanceIndividuelle(all, cfg, { memberIds: ["karim-belaid"] }).rows).toHaveLength(1);
  });
});

describe("souffrances par vendeur", () => {
  it("compte les 5 types depuis l'historique", () => {
    const karim = sufferingByMember(all, cfg).find((r) => r.memberId === "karim-belaid")!;
    expect(karim).toMatchObject({ assignments: 2, total: 3, rate: 100, byType: { CLASSIQUE: 2, SUR_RAPPEL: 1, SVI: 0, SUR_RDV: 0, PROPOSITION: 0 } });
    const transferred = transferLead(lead(3950140), "marc-vidal", { config: cfg, nowMs: NOW, memberId: "yann-legoff", withCallback: false });
    expect(sufferingByMember([transferred], cfg).find((r) => r.memberId === "yann-legoff")!.transfers).toBe(1);
  });
});

describe("prise en charge", () => {
  it("répartit les délais en <30m / <1h / <2h / +2h, appels à part", () => {
    // 3950112 traité comme un appel entrant pour couvrir la colonne « appels ».
    const withCall = all.map((l) => (l.id === 3950112 ? { ...l, channel: "TELEPHONE" as const } : l));
    const r = takeoverDelays(withCall, NOW);
    expect(r.calls.count).toBe(0);
    expect(r.otherChannels).toEqual({ count: 3, lt30: 33.3, lt60: 0, lt120: 33.3, over120: 33.3 });
    const late = takeoverDelays(withCall, t("2026-03-10T15:00:00+01:00"));
    expect(late.calls).toEqual({ count: 1, lt30: 0, lt60: 0, lt120: 0, over120: 100 });
    const fast = { ...lead(3950112), channel: "TELEPHONE" as const, firstHandledAt: "2026-03-10T09:55:00.000Z" };
    expect(takeoverDelays([fast], NOW).calls.lt60).toBe(100);
  });
});

describe("SVI", () => {
  it("résume le traitement des SVI", () => {
    expect(sviTreatment(all)).toEqual({ total: 2, masked: 1, maskedInSuffering: 1, unlocked: 1, unlockRate: 50 });
    expect(sviTreatment([])).toEqual({ total: 0, masked: 0, maskedInSuffering: 0, unlocked: 0, unlockRate: 0 });
  });

  it("résume le traitement des leads E-MILY", () => {
    const base = lead(3950140);
    const qualified = { ...base, id: 1, emily: { qualified: true, summary: "x" }, firstHandledAt: "2026-03-10T10:00:00.000Z" };
    const message = { ...base, id: 2, emily: { qualified: false, summary: "" } };
    expect(emilyTreatment([...all, qualified, message])).toEqual({ total: 2, qualified: 1, handled: 1, treatmentRate: 50 });
  });
});

describe("stocks et rue multi-couloirs", () => {
  const stock = generateSyntheticStock(cfg, NOW);

  it("filtre le stock et compte les candidats au déstockage", () => {
    const r = stockPerformance(stock, { concessionIds: ["peugeot-orange"], brands: ["PEUGEOT"], energies: ["DIESEL", "ESSENCE", "HYBRIDE", "HYBRIDE_RECHARGEABLE", "ELECTRIQUE"] });
    expect(r.rows.every((v) => v.concessionId === "peugeot-orange" && v.brand === "PEUGEOT")).toBe(true);
    expect(r.rows[0]!.daysInStock).toBeGreaterThanOrEqual(r.rows.at(-1)!.daysInStock);
    expect(r.destockingCandidates).toBe(r.rows.filter((v) => v.daysInStock > 180 && v.associatedLeadsCount === 0).length);
    expect(stockPerformance(stock).rows).toHaveLength(420);
  });

  it("regroupe les leads ouverts par vendeur, Piscine et SVI", () => {
    const corridors = streetCorridors([...all, { ...lead(3950140), id: 2, status: "EVAPORE", isAccessibleInLms: false } as LeadState], cfg);
    expect(corridors.find((c) => c.id === "SVI")!.leadIds).toEqual([3950112]);
    expect(corridors.find((c) => c.id === "POOL")!.leadIds).toEqual([3950140]);
    expect(corridors.find((c) => c.id === "karim-belaid")).toMatchObject({ leadIds: [3918279, 3918434], atRisk: 2 });
  });

  it("assemble le tableau de bord complet", () => {
    const r = buildSupervisionReport(all, stock, cfg, NOW, { concessionIds: ["citroen-grasse"] });
    expect(r.concessions.total.nbLeads).toBe(2);
    expect(r.stock.rows.every((v) => v.concessionId === "citroen-grasse")).toBe(true);
    expect(r.svi.total).toBe(0);
    expect(r.corridors.find((c) => c.id === "karim-belaid")!.leadIds).toHaveLength(2);
  });
});

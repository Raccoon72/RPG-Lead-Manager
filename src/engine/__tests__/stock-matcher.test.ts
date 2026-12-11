import { describe, expect, it } from "vitest";
import { LeadStateSchema } from "../../schemas/lead-state";
import {
  carryingCostSaved,
  changeConcession,
  isEligibleForDestockingPriority,
  matchStock,
  meetsHardCriteria,
  needFromLead,
  selectVehicleForLead,
  setDestockingPriority,
  transferLead,
  type VehicleNeed,
} from "../stock-matcher";
import type { SyntheticVehicle } from "../synthetic-stock-generator";
import { config, lead, t } from "./fixtures";

const cfg = config();
const NOW = t("2026-03-10T11:00:00+01:00");
const v = (id: string, o: Partial<SyntheticVehicle> = {}): SyntheticVehicle => ({
  id,
  reference: `REF-${id}`,
  policeNumber: "400000",
  concessionId: "peugeot-orange",
  location: "Peugeot Orange",
  parc: "VO",
  brand: "PEUGEOT",
  model: "308 SW",
  energy: "DIESEL",
  gearbox: "MANUELLE",
  firstRegistrationDate: "2021-01-01",
  registration: "AB-123-CD",
  mileage: 60000,
  priceEur: 18000,
  entryDate: "2025-01-01",
  daysInStock: 30,
  associatedLeadsCount: 0,
  isJustSoldTrap: false,
  isMultiBrandTradeIn: false,
  destockingPriority: false,
  ...o,
});
const need: VehicleNeed = { concessionId: "peugeot-orange", parc: "VO", brand: "Peugeot", model: "308 sw", fuel: "DIESEL", gearbox: null, budgetEur: 20000, maxMileage: 80000 };

describe("critères durs et souples", () => {
  it("applique parc, énergie, boîte et budget +10 %", () => {
    expect(meetsHardCriteria(v("a"), need)).toBe(true);
    expect(meetsHardCriteria(v("a", { parc: "VN" }), need)).toBe(false);
    expect(meetsHardCriteria(v("a", { energy: "ESSENCE" }), need)).toBe(false);
    expect(meetsHardCriteria(v("a", { gearbox: "AUTOMATIQUE" }), { ...need, gearbox: "MANUELLE" })).toBe(false);
    expect(meetsHardCriteria(v("a", { priceEur: 22000 }), need)).toBe(true);
    expect(meetsHardCriteria(v("a", { priceEur: 22001 }), need)).toBe(false);
  });

  it("classe par score souple, puis Priorité Déstockage, puis ancienneté", () => {
    const stock = [
      v("parfait-recent"),
      v("parfait-dormant", { daysInStock: 300 }),
      v("parfait-tag", { daysInStock: 200, destockingPriority: true }),
      v("autre-marque", { brand: "RENAULT", model: "Megane" }),
      v("km", { mileage: 120000 }),
      v("ailleurs", { concessionId: "peugeot-carpentras" }),
      v("trop-cher", { priceEur: 40000 }),
    ];
    const r = matchStock(need, stock);
    expect(r.map((c) => c.vehicle.id)).toEqual(["parfait-tag", "parfait-dormant", "parfait-recent", "km", "ailleurs", "autre-marque"]);
    expect(r.find((c) => c.vehicle.id === "ailleurs")).toMatchObject({ score: 80, otherConcession: true, softMisses: ["CONCESSION"] });
    expect(r.find((c) => c.vehicle.id === "autre-marque")!.score).toBe(35);
    expect(matchStock(need, stock, { includeOtherConcessions: false, limit: 2 }).map((c) => c.vehicle.id)).toEqual(["parfait-tag", "parfait-dormant"]);
    expect(matchStock({ ...need, parc: null, brand: null, model: null, fuel: null, budgetEur: null, maxMileage: null }, [v("x")])[0]!.score).toBe(100);
  });

  it("déduit le besoin depuis la fiche", () => {
    expect(needFromLead(lead(3950140))).toMatchObject({ parc: "VO", brand: "PEUGEOT", model: "308 SW", fuel: "DIESEL", budgetEur: null });
    expect(needFromLead(lead(3950112)).model).toBeNull();
  });
});

describe("frais de portage et Priorité Déstockage", () => {
  it("12 €/jour sur un dormant ou un véhicule tagué, sinon 0", () => {
    expect(carryingCostSaved(v("a", { daysInStock: 200 }), 12)).toBe(2400);
    expect(carryingCostSaved(v("a", { daysInStock: 100, destockingPriority: true }), 12)).toBe(1200);
    expect(carryingCostSaved(v("a", { daysInStock: 100 }), 12)).toBe(0);
  });

  it("ne tague que les véhicules > 180 j sans lead", () => {
    const stock = [v("ok", { daysInStock: 200 }), v("lead", { daysInStock: 200, associatedLeadsCount: 1 }), v("jeune")];
    const r = setDestockingPriority(stock, ["ok", "lead", "jeune", "inconnu"]);
    expect(r.vehicles.map((x) => x.destockingPriority)).toEqual([true, false, false]);
    expect(r.rejectedIds).toEqual(["lead", "jeune", "inconnu"]);
    expect(setDestockingPriority(r.vehicles, ["ok"], false).vehicles[0]!.destockingPriority).toBe(false);
    expect(isEligibleForDestockingPriority(v("x", { daysInStock: 181 }))).toBe(true);
  });
});

describe("sélection d'un véhicule pour un lead", () => {
  const ctx = { dailyCarryingCostEur: 12, nowMs: NOW, memberId: "julien-peyre" };

  it("associe le véhicule, incrémente associatedLeadsCount et calcule les frais économisés", () => {
    const stock = [v("a", { daysInStock: 250 }), v("b")];
    const r = selectVehicleForLead(lead(3950140), stock, "a", ctx);
    if (r.outcome !== "MATCHED") throw new Error("attendu MATCHED");
    expect(r.vehicles[0]!.associatedLeadsCount).toBe(1);
    expect(r.vehicles[1]).toBe(stock[1]);
    expect(r.carryingCostSavedEur).toBe(3000);
    expect(r.requiresConcessionChange).toBe(false);
    expect(r.lead.wantedVehicle).toMatchObject({ stockReference: "REF-a", brand: "PEUGEOT", mileage: 60000 });
    expect(LeadStateSchema.safeParse(r.lead).success).toBe(true);
  });

  it("signale qu'un véhicule d'une autre concession impose un changement de concession", () => {
    const r = selectVehicleForLead(lead(3950140), [v("a", { concessionId: "peugeot-carpentras" })], "a", ctx);
    expect(r.outcome === "MATCHED" && r.requiresConcessionChange).toBe(true);
  });

  it("déclenche le rebond sur un piège « vendu ce matin »", () => {
    const stock = [v("piege", { isJustSoldTrap: true }), v("piege2", { isJustSoldTrap: true }), v("alt", { model: "2008" })];
    const r = selectVehicleForLead(lead(3950140), stock, "piege", ctx);
    if (r.outcome !== "JUST_SOLD") throw new Error("attendu JUST_SOLD");
    expect(r.alternatives.map((c) => c.vehicle.id)).toEqual(["alt"]);
    expect(r.vehicles[0]!.associatedLeadsCount).toBe(0);
    expect(r.lead.journal[0]!.title).toBe("VÉHICULE VENDU CE MATIN");
  });

  it("refuse un véhicule inconnu", () => {
    expect(() => selectVehicleForLead(lead(3950140), [], "x", ctx)).toThrow(/inconnu/);
  });
});

describe("transfert et changement de concession", () => {
  const ctx = { config: cfg, nowMs: NOW, memberId: "yann-legoff" };

  it("change de concession et désaffecte le vendeur", () => {
    const out = changeConcession(lead(3950140), "peugeot-carpentras", ctx);
    expect(out).toMatchObject({ concessionId: "peugeot-carpentras", assignedMemberId: null });
    expect(out.journal[0]).toMatchObject({ kind: "CONCESSION_CHANGED", comment: "Peugeot Carpentras" });
  });

  it("refuse une concession inconnue, identique ou sans l'univers", () => {
    expect(() => changeConcession(lead(3950140), "x", ctx)).toThrow(/inconnue/);
    expect(() => changeConcession(lead(3950140), "peugeot-orange", ctx)).toThrow(/déjà/);
    const pro = { ...lead(3950140), client: { ...lead(3950140).client, univers: "PRO" as const } };
    expect(() => changeConcession(pro, "citroen-grasse", ctx)).toThrow(/univers/);
  });

  it("transfère le lead et le rappel à un collègue", () => {
    const l = { ...lead(3950140), callbacks: [{ id: "c", dueAt: "2026-03-11T10:00:00+01:00", comment: "", createdBy: "julien-peyre", status: "PLANIFIE" as const }] };
    const out = transferLead(l, "marc-vidal", { ...ctx, withCallback: true });
    expect(out.assignedMemberId).toBe("marc-vidal");
    expect(out.callbacks[0]!.createdBy).toBe("marc-vidal");
    expect(out.journal[0]!.title).toBe("TRANSFERT DU LEAD ET DU RAPPEL");
    const plain = transferLead(l, "marc-vidal", { ...ctx, withCallback: false });
    expect(plain.callbacks[0]!.createdBy).toBe("julien-peyre");
    expect(plain.journal[0]!.title).toBe("TRANSFERT DU LEAD");
  });

  it("refuse un membre inconnu, absent, d'une autre concession ou d'un autre univers", () => {
    const go = (id: string) => () => transferLead(lead(3950140), id, { ...ctx, withCallback: false });
    expect(go("x")).toThrow(/inconnu/);
    expect(go("robin-faure")).toThrow(/absent/);
    expect(go("nadia-roux")).toThrow(/Changer de concession/);
    const vn = { ...lead(3950140), client: { ...lead(3950140).client, univers: "VN" as const } };
    expect(() => transferLead(vn, "julien-peyre", { ...ctx, withCallback: false })).toThrow(/univers/);
  });
});

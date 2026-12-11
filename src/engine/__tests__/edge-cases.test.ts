import { describe, expect, it } from "vitest";
import type { LeadState } from "../../schemas/lead-state";
import type { TeamMember } from "../../schemas/upyourleads-config";
import { buildExecutiveReport } from "../executive-insights";
import { scheduleFutureTask } from "../infomediary-street";
import { createRng, type Rng } from "../random";
import { matchStock, transferLead, type VehicleNeed } from "../stock-matcher";
import type { SyntheticVehicle } from "../synthetic-stock-generator";
import { applyBotActions, perceivedValue, planBotTurn, type BotContext } from "../team-bots";
import { config, lead, t } from "./fixtures";

const cfg = config();
const NOW = t("2026-03-10T11:00:00+01:00");
const veh = (id: string, o: Partial<SyntheticVehicle> = {}): SyntheticVehicle => ({
  id, reference: `REF-${id}`, policeNumber: "1", concessionId: "peugeot-orange", location: "Peugeot Orange", parc: "VO", brand: "PEUGEOT", model: "308 SW",
  energy: "DIESEL", gearbox: "MANUELLE", firstRegistrationDate: "2021-01-01", registration: "AB-123-CD", mileage: 60000, priceEur: 18000, entryDate: "2025-01-01",
  daysInStock: 30, associatedLeadsCount: 0, isJustSoldTrap: false, isMultiBrandTradeIn: false, destockingPriority: false, ...o,
});
const fixed = (value: number): Rng => ({ ...createRng(1), next: () => value });
const bot = (archetype: NonNullable<TeamMember["bot"]>["archetype"]): TeamMember => ({
  id: "marc-vidal", displayName: "Bot", role: "VENDEUR", concessionIds: ["peugeot-orange"], univers: ["VN", "VO"], brands: [], absent: false, note: "", restDays: [],
  bot: { archetype, intensity: 1 },
});
const ctx = (ls: LeadState[], o: Partial<BotContext> = {}): BotContext => ({ config: cfg, nowMs: NOW, leads: ls, vehicles: [], rng: fixed(0), ...o });

describe("cas limites", () => {
  it("pseudonymise au-delà de 26 collaborateurs", () => {
    const players = Array.from({ length: 28 }, (_, i) => ({ playerId: `p${i}`, displayName: `P${i}`, concessionId: "peugeot-orange" }));
    const r = buildExecutiveReport([], { config: cfg, players, bestPostures: {} });
    expect(r.matrix.slice(25).map((m) => m.displayName)).toEqual(["Collaborateur Z", "Collaborateur A1", "Collaborateur B1"]);
  });

  it("passe en DEPASSE seulement les rappels planifiés échus", () => {
    const cb = (id: string, dueAt: string) => ({ id, dueAt, comment: "", createdBy: "karim-belaid", status: "PLANIFIE" as const });
    const l = { ...lead(3918279), callbacks: [cb("old", "2026-03-09T10:00:00+01:00"), cb("later", "2026-03-12T10:00:00+01:00")] };
    const r = scheduleFutureTask(l, { kind: "CALLBACK", id: "new", dueMs: t("2026-03-11T10:00:00+01:00"), memberId: "karim-belaid", comment: "" }, { config: cfg, nowMs: NOW });
    expect(r.lead.callbacks.map((c) => [c.id, c.status])).toEqual([["old", "DEPASSE"], ["later", "PLANIFIE"], ["new", "PLANIFIE"]]);
  });

  it("à score et priorité égaux, le véhicule le plus ancien en stock passe devant", () => {
    const need: VehicleNeed = { concessionId: "peugeot-orange", parc: "VO", brand: "Peugeot", model: "308 sw", fuel: "DIESEL", gearbox: null, budgetEur: 20000, maxMileage: 80000 };
    expect(matchStock(need, [veh("jeune", { daysInStock: 10 }), veh("vieux", { daysInStock: 90 })]).map((c) => c.vehicle.id)).toEqual(["vieux", "jeune"]);
    expect(matchStock(need, [veh("b"), veh("a")]).map((c) => c.vehicle.id)).toEqual(["a", "b"]);
  });

  it("un transfert avec rappel ne réattribue pas les rappels déjà clos", () => {
    const l = { ...lead(3950140), callbacks: [{ id: "c", dueAt: "2026-03-01T10:00:00+01:00", comment: "", createdBy: "julien-peyre", status: "DEPASSE" as const }] };
    const out = transferLead(l, "marc-vidal", { config: cfg, nowMs: NOW, memberId: "julien-peyre", withCallback: true });
    expect(out.callbacks[0]!.createdBy).toBe("julien-peyre");
  });

  it("valeur perçue : VN, budget, marque, chaleur", () => {
    const base = lead(3950140);
    const cold = { ...base, client: { ...base.client, receptivity: "COLD" as const }, wantedVehicle: { ...base.wantedVehicle, type: "VO" as const, budgetEur: null, brand: null } };
    expect(perceivedValue(cold)).toBe(0);
    expect(perceivedValue({ ...cold, client: { ...cold.client, receptivity: "HOT" }, wantedVehicle: { ...cold.wantedVehicle, type: "VN", budgetEur: 20000, brand: "Peugeot" } })).toBe(65_000);
  });

  it("CHERRY_PICKER départage deux leads de même valeur par ancienneté", () => {
    const base = lead(3950140);
    const rich = (id: number, receivedAt: string): LeadState => ({ ...base, id, receivedAt, wantedVehicle: { ...base.wantedVehicle, type: "VN", budgetEur: 30000 } });
    const actions = planBotTurn(bot("CHERRY_PICKER"), ctx([rich(2, "2026-03-10T10:50:00+01:00"), rich(1, "2026-03-10T10:00:00+01:00")]));
    expect(actions[0]).toMatchObject({ type: "PICK_FROM_POOL", leadId: 1 });
  });

  it("rappel de bot sur une concession jamais ouverte : échéance brute", () => {
    const closed = structuredClone(cfg);
    const orange = closed.concessions.find((c) => c.id === "peugeot-orange")!;
    for (const d of Object.keys(orange.openingHours) as (keyof typeof orange.openingHours)[]) orange.openingHours[d] = [];
    const untreated = { ...lead(3950140), assignedMemberId: "marc-vidal" };
    const actions = planBotTurn(bot("DILIGENT"), ctx([untreated], { config: closed }));
    const cb = actions.find((a) => a.type === "SCHEDULE_CALLBACK");
    expect(cb).toMatchObject({ dueMs: NOW + 24 * 3600 * 1000 });
  });

  it("un bot qui appelle un lead aux coordonnées masquées passe par le SVI", () => {
    const masked = { ...lead(3950112), assignedMemberId: "marc-vidal" };
    const out = applyBotActions([{ type: "CALL", memberId: "marc-vidal", leadId: 3950112 }], ctx([masked]));
    expect(out.leads[0]!.svi!.coordinatesUnlocked).toBe(true);
    expect(out.leads[0]!.contactAttempts.at(-1)!.viaSvi).toBe(true);
  });
});

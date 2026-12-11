import { describe, expect, it } from "vitest";
import type { LeadState } from "../../schemas/lead-state";
import type { TeamMember } from "../../schemas/upyourleads-config";
import { createRng, type Rng } from "../random";
import type { SyntheticVehicle } from "../synthetic-stock-generator";
import {
  applyBotActions,
  coachBot,
  effectiveBehavior,
  perceivedValue,
  planBotTurn,
  runBotsTurn,
  setPoolVehicleInfo,
  type BotContext,
} from "../team-bots";
import { config, lead, leads, t } from "./fixtures";

const cfg = config();
const NOW = t("2026-03-10T11:00:00+01:00");
const fixed = (value: number): Rng => ({ ...createRng(1), next: () => value });
const bot = (archetype: NonNullable<TeamMember["bot"]>["archetype"], o: Partial<TeamMember> = {}): TeamMember => ({
  id: "marc-vidal",
  displayName: "Bot",
  role: "VENDEUR",
  concessionIds: ["peugeot-orange"],
  univers: ["VN", "VO"],
  brands: [],
  absent: false,
  note: "",
  restDays: [],
  bot: { archetype, intensity: 1 },
  ...o,
});
const lowVo = (): LeadState => lead(3950140); // piscine Orange, VO sans budget
const highVn = (): LeadState => {
  const l = lead(3950140);
  return { ...l, id: 1, receivedAt: "2026-03-10T10:58:00+01:00", client: { ...l.client, univers: "VN", receptivity: "HOT" }, wantedVehicle: { ...l.wantedVehicle, type: "VN", budgetEur: 35000 } };
};
const mine = (l: LeadState, o: Partial<LeadState> = {}): LeadState => ({ ...l, assignedMemberId: "marc-vidal", ...o });
const vehicle = (o: Partial<SyntheticVehicle> = {}): SyntheticVehicle => ({
  id: "v1", reference: "REF-1", policeNumber: "1", concessionId: "peugeot-orange", location: "Peugeot Orange", parc: "VO", brand: "PEUGEOT", model: "308 SW", energy: "DIESEL",
  gearbox: "MANUELLE", firstRegistrationDate: null, registration: "AA-111-AA", mileage: 50000, priceEur: 15000, entryDate: "2025-01-01", daysInStock: 250,
  associatedLeadsCount: 0, isJustSoldTrap: false, isMultiBrandTradeIn: false, destockingPriority: false, ...o,
});
const ctx = (ls: LeadState[], o: Partial<BotContext> = {}): BotContext => ({ config: cfg, nowMs: NOW, leads: ls, vehicles: [], rng: fixed(0), ...o });

describe("réglages", () => {
  it("dose le biais par l'intensité", () => {
    expect(effectiveBehavior({ ...bot("STOCK_BLIND"), bot: null }, fixed(0))).toBeNull();
    expect(effectiveBehavior(bot("DILIGENT"), fixed(0))).toBe("DILIGENT");
    expect(effectiveBehavior(bot("STOCK_BLIND"), fixed(0.5))).toBe("STOCK_BLIND");
    expect(effectiveBehavior(bot("STOCK_BLIND", { bot: { archetype: "STOCK_BLIND", intensity: 0.3 } }), fixed(0.5))).toBe("DILIGENT");
  });

  it("le coaching réduit l'intensité jusqu'à 0", () => {
    expect(coachBot(bot("OVERWHELMED")).bot!.intensity).toBeCloseTo(0.65);
    expect(coachBot(bot("OVERWHELMED"), 5).bot!.intensity).toBe(0);
    expect(() => coachBot({ ...bot("OVERWHELMED"), bot: null })).toThrow();
  });

  it("le switch Piscine se règle par concession", () => {
    const off = setPoolVehicleInfo(cfg, "peugeot-orange", false);
    expect(off.concessions.find((c) => c.id === "peugeot-orange")!.pool.showVehicleInfoOnUnassignedLeads).toBe(false);
    expect(off.concessions.find((c) => c.id === "peugeot-carpentras")!.pool.showVehicleInfoOnUnassignedLeads).toBe(true);
    expect(() => setPoolVehicleInfo(cfg, "x", false)).toThrow();
  });

  it("estime la valeur perçue d'un lead", () => {
    expect(perceivedValue(highVn())).toBe(30_000 + 35_000 + 5_000 + 10_000);
    expect(perceivedValue(lowVo())).toBe(5_000);
  });
});

describe("archétypes", () => {
  it("CHERRY_PICKER écrème la piscine quand les infos véhicule sont visibles", () => {
    const actions = planBotTurn(bot("CHERRY_PICKER"), ctx([lowVo(), highVn()]));
    expect(actions).toEqual([{ type: "PICK_FROM_POOL", memberId: "marc-vidal", leadId: 1 }]);
    const none = planBotTurn(bot("CHERRY_PICKER"), ctx([lowVo()]));
    expect(none).toEqual([{ type: "IDLE", memberId: "marc-vidal", reason: "NOTHING_TO_DO" }]);
  });

  it("CHERRY_PICKER prend le plus ancien quand le switch Piscine est coupé", () => {
    const actions = planBotTurn(bot("CHERRY_PICKER"), ctx([lowVo(), highVn()], { config: setPoolVehicleInfo(cfg, "peugeot-orange", false) }));
    expect(actions[0]).toEqual({ type: "PICK_FROM_POOL", memberId: "marc-vidal", leadId: 3950140 });
  });

  it("ignore la piscine d'une concession qui n'en a pas", () => {
    const l = { ...lowVo(), concessionId: "citroen-grasse" };
    expect(planBotTurn(bot("DILIGENT", { concessionIds: ["citroen-grasse"] }), ctx([l]))[0]!.type).toBe("IDLE");
  });

  it("DILIGENT pioche, appelle et pose un rappel au prochain créneau ouvert", () => {
    const actions = planBotTurn(bot("DILIGENT"), ctx([lowVo(), mine(highVn())]));
    expect(actions.map((a) => a.type)).toEqual(["PICK_FROM_POOL", "CALL", "SCHEDULE_CALLBACK"]);
    const cb = actions[2] as { dueMs: number };
    expect(cb.dueMs).toBe(t("2026-03-11T11:00:00+01:00"));
  });

  it("un bot absent ne fait rien ; un humain n'est pas piloté", () => {
    expect(planBotTurn(bot("DILIGENT", { absent: true }), ctx([lowVo()]))).toEqual([{ type: "IDLE", memberId: "marc-vidal", reason: "ABSENT" }]);
    expect(planBotTurn({ ...bot("DILIGENT"), bot: null }, ctx([lowVo()]))).toEqual([]);
  });

  it("OVERWHELMED décroche au-delà de 2 leads et ne pose pas de rappel", () => {
    const three = [1, 2, 3].map((id) => mine(lowVo(), { id }));
    expect(planBotTurn(bot("OVERWHELMED"), ctx(three))).toEqual([{ type: "IDLE", memberId: "marc-vidal", reason: "OVERWHELMED" }]);
    expect(planBotTurn(bot("OVERWHELMED"), ctx([mine(lowVo()), highVn()])).map((a) => a.type)).toEqual(["CALL"]);
  });

  it("FOLLOWUP_HOARDER pioche deux leads et repousse le rappel à J+7", () => {
    const actions = planBotTurn(bot("FOLLOWUP_HOARDER"), ctx([lowVo(), highVn(), mine(lowVo(), { id: 5 })]));
    expect(actions.map((a) => a.type)).toEqual(["PICK_FROM_POOL", "PICK_FROM_POOL", "SCHEDULE_CALLBACK"]);
    expect((actions[2] as { dueMs: number }).dueMs).toBe(t("2026-03-17T11:00:00+01:00"));
    const withFuture = mine(lowVo(), { callbacks: [{ id: "c", dueAt: "2026-03-12T10:00:00+01:00", comment: "", createdBy: "marc-vidal", status: "PLANIFIE" }] });
    expect(planBotTurn(bot("FOLLOWUP_HOARDER"), ctx([withFuture]))).toEqual([]);
  });

  it("STOCK_BLIND ne cherche dans le stock que si le véhicule est en Priorité Déstockage", () => {
    const treated = mine(lowVo(), { firstHandledAt: "2026-03-10T10:00:00Z" });
    expect(planBotTurn(bot("DILIGENT"), ctx([treated], { vehicles: [vehicle()] }))).toEqual([{ type: "MATCH_STOCK", memberId: "marc-vidal", leadId: 3950140, vehicleId: "v1" }]);
    expect(planBotTurn(bot("STOCK_BLIND"), ctx([treated], { vehicles: [vehicle()] }))).toEqual([]);
    expect(planBotTurn(bot("STOCK_BLIND"), ctx([treated], { vehicles: [vehicle({ destockingPriority: true })] }))[0]!.type).toBe("MATCH_STOCK");
  });

  it("PROTOCOL_SKIPPER clôture sans respecter le parcours", () => {
    const ready = mine(lowVo(), { firstHandledAt: "2026-03-10T10:00:00Z", client: { ...lowVo().client, receptivity: "HOT" }, wantedVehicle: { ...lowVo().wantedVehicle, stockReference: "REF-1" } });
    expect(planBotTurn(bot("PROTOCOL_SKIPPER"), ctx([ready]))).toEqual([{ type: "CLOSE_SUCCESS", memberId: "marc-vidal", leadId: 3950140, skipProtocol: true }]);
    expect(planBotTurn(bot("DILIGENT"), ctx([ready]))).toEqual([{ type: "CLOSE_SUCCESS", memberId: "marc-vidal", leadId: 3950140, skipProtocol: false }]);
    const tepid = { ...ready, client: { ...ready.client, receptivity: "WARM" as const } };
    expect(planBotTurn(bot("DILIGENT"), ctx([tepid]))).toEqual([]);
  });
});

describe("application des actions", () => {
  it("applique pioche, appel, rappel et association stock", () => {
    const c = ctx([lowVo()], { vehicles: [vehicle()] });
    const out = applyBotActions(
      [
        { type: "PICK_FROM_POOL", memberId: "marc-vidal", leadId: 3950140 },
        { type: "PICK_FROM_POOL", memberId: "julien-peyre", leadId: 3950140 },
        { type: "CALL", memberId: "marc-vidal", leadId: 3950140 },
        { type: "MATCH_STOCK", memberId: "marc-vidal", leadId: 3950140, vehicleId: "v1" },
        { type: "SCHEDULE_CALLBACK", memberId: "marc-vidal", leadId: 3950140, dueMs: t("2026-03-11T10:00:00+01:00") },
        { type: "CALL", memberId: "marc-vidal", leadId: 999 },
        { type: "IDLE", memberId: "marc-vidal", reason: "NOTHING_TO_DO" },
      ],
      c,
    );
    expect(out.applied).toHaveLength(5);
    const l = out.leads[0]!;
    expect(l).toMatchObject({ assignedMemberId: "marc-vidal", status: "A_RAPPELER_PAR_LE_VENDEUR", pedestrian: { lane: "WAITING_ROOM" } });
    expect(l.wantedVehicle.stockReference).toBe("REF-1");
    expect(out.vehicles[0]!.associatedLeadsCount).toBe(1);
    expect(out.carryingCostSavedEur).toBe(250 * 12);
  });

  it("la clôture d'un PROTOCOL_SKIPPER est non conforme ; celle d'un DILIGENT passe", () => {
    const ready = mine(lowVo(), { firstHandledAt: "2026-03-10T10:00:00Z", client: { ...lowVo().client, receptivity: "HOT" }, wantedVehicle: { ...lowVo().wantedVehicle, stockReference: "REF-1" } });
    const skip = applyBotActions([{ type: "CLOSE_SUCCESS", memberId: "marc-vidal", leadId: 3950140, skipProtocol: true }], ctx([ready]));
    expect(skip.leads[0]!.status).toBe("CLOS_SUCCES");
    expect(skip.compliance[0]!.result).toMatchObject({ passed: false, missing: ["PRESENTATION_VIDEO_SENT"] });
    const good = applyBotActions([{ type: "CLOSE_SUCCESS", memberId: "marc-vidal", leadId: 3950140, skipProtocol: false }], ctx([ready]));
    expect(good.compliance[0]!.result.passed).toBe(true);
    const vnBlocked = { ...ready, client: { ...ready.client, univers: "VN" as const, civility: "NC" as const } };
    const blocked = applyBotActions([{ type: "CLOSE_SUCCESS", memberId: "marc-vidal", leadId: 3950140, skipProtocol: false }], ctx([vnBlocked]));
    expect(blocked.applied).toEqual([]);
    expect(blocked.leads[0]!.status).not.toBe("CLOS_SUCCES");
  });

  it("le rebond sur un piège ne compte pas de frais économisés", () => {
    const out = applyBotActions([{ type: "MATCH_STOCK", memberId: "marc-vidal", leadId: 3950140, vehicleId: "v1" }], ctx([mine(lowVo())], { vehicles: [vehicle({ isJustSoldTrap: true })] }));
    expect(out.carryingCostSavedEur).toBe(0);
  });

  it("fait jouer toute l'équipe virtuelle de façon déterministe", () => {
    const c = { config: cfg, nowMs: NOW, leads: leads(), vehicles: [vehicle()] };
    const a = runBotsTurn(cfg.team, { ...c, rng: createRng(42) });
    const b = runBotsTurn(cfg.team, { ...c, rng: createRng(42) });
    expect(a).toEqual(b);
    expect(a.applied.length).toBeGreaterThan(0);
    expect(a.applied.every((x) => cfg.team.find((m) => m.id === x.memberId)!.bot)).toBe(true);
  });
});

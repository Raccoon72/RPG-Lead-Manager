import { describe, expect, it } from "vitest";
import { LeadStateSchema, type LeadState } from "../../schemas/lead-state";
import {
  concessionOf,
  countLeadsAtRisk,
  areCoordinatesMasked,
  createEmilyLead,
  detectSuffering,
  emilyTakeover,
  initialSviState,
  sviOf,
  visibleClient,
  infomediaryTypeOf,
  recordContactAttempt,
  scheduleFutureTask,
  sufferingCell,
  tickLead,
  tickStreet,
  transitionSuffering,
} from "../infomediary-street";
import { degradeReceptivity } from "../lead-ops";
import { config, lead, leads, t } from "./fixtures";

const cfg = config();
const valid = (l: LeadState) => expect(LeadStateSchema.safeParse(l).error?.issues ?? []).toEqual([]);
const tick = (l: LeadState, from: string, to: string, open?: number[]) => {
  const events: Parameters<typeof tickLead>[2] = [];
  const out = tickLead(l, { config: cfg, fromMs: t(from), toMs: t(to), openLeadIds: open ? new Set(open) : undefined }, events);
  return { lead: out, events };
};
const call = (univers: "VN" | "VO" | "ATELIER" | "AUTRE" | "PRO", id = 9000001) =>
  createEmilyLead(cfg, { id, concessionId: "peugeot-carpentras", univers, nowMs: t("2026-03-10T11:00:00+01:00"), callerPhone: "+33 6 00 00 00 99", campaignNumber: 1 });

describe("référentiels", () => {
  it("lèvent une erreur sur un identifiant inconnu", () => {
    expect(() => concessionOf(cfg, "x")).toThrow();
    expect(() => infomediaryTypeOf(cfg, "x")).toThrow();
    expect(() => sufferingCell({ ...cfg, sufferingMatrix: { ...cfg.sufferingMatrix, cells: [] } }, "VO", "LABEL_VO")).toThrow();
  });
});

describe("machine à états des souffrances", () => {
  const none = { active: false, currentType: null, since: null, history: [] };

  it("autorise NONE → type → NONE et conserve l'historique", () => {
    const s1 = transitionSuffering(none, "SUR_RDV", 0);
    expect(s1).toMatchObject({ active: true, currentType: "SUR_RDV", history: [{ type: "SUR_RDV" }] });
    expect(transitionSuffering(s1, "SUR_RDV", 5)).toBe(s1);
    const s2 = transitionSuffering(s1, null, 10);
    expect(s2).toMatchObject({ active: false, currentType: null, history: [{ type: "SUR_RDV" }] });
    expect(transitionSuffering(none, null, 0)).toBe(none);
  });

  it("interdit de passer d'un type actif à un autre", () => {
    expect(() => transitionSuffering(transitionSuffering(none, "CLASSIQUE", 0), "SUR_RAPPEL", 1)).toThrow(/interdite/);
  });
});

describe("détection des 5 souffrances", () => {
  it("CLASSIQUE : lead non traité au-delà du délai de la matrice (minutes ouvrées)", () => {
    const l = lead(3950140); // Spoticar VO reçu 10:55, matrice VO × LABEL_VO = 60 min
    expect(detectSuffering(l, cfg, t("2026-03-10T11:30:00+01:00"))).toBeNull();
    expect(detectSuffering(l, cfg, t("2026-03-10T14:56:00+01:00"))).toBe("CLASSIQUE");
  });

  it("SUR_RAPPEL : rappel échu non tenu", () => {
    const l = { ...lead(3918279), callbacks: [{ id: "c", dueAt: "2026-03-10T10:00:00+01:00", comment: "", createdBy: "karim-belaid", status: "PLANIFIE" as const }] };
    expect(detectSuffering(l, cfg, t("2026-03-10T10:20:00+01:00"))).toBeNull();
    expect(detectSuffering(l, cfg, t("2026-03-10T10:30:00+01:00"))).toBe("SUR_RAPPEL");
  });

  it("SUR_RDV : RDV passé sans suite", () => {
    const l = lead(3950155); // RDV 15:00, seuil 60 min
    expect(detectSuffering(l, cfg, t("2026-03-10T15:30:00+01:00"))).toBeNull();
    expect(detectSuffering(l, cfg, t("2026-03-10T16:00:00+01:00"))).toBe("SUR_RDV");
  });

  it("PROPOSITION : proposition sans retour au-delà de 48 h ouvrées", () => {
    const l = lead(3893498);
    expect(detectSuffering(l, cfg, t("2026-03-10T11:00:00+01:00"))).toBeNull();
    expect(detectSuffering(l, cfg, t("2026-03-13T10:00:00+01:00"))).toBe("PROPOSITION");
    const noJournal = { ...l, journal: l.journal.filter((e) => e.kind !== "PROPOSAL_SENT") };
    expect(detectSuffering(noJournal, cfg, t("2026-03-13T10:00:00+01:00"))).toBeNull();
  });

  it("ignore les leads clos", () => {
    expect(detectSuffering({ ...lead(3950140), status: "CLOS_ECHEC" }, cfg, t("2026-03-20T10:00:00+01:00"))).toBeNull();
  });
});

describe("tick de la rue", () => {
  it("fait avancer le piéton selon les minutes ouvrées et la matrice, puis le fait souffrir", () => {
    const { lead: l, events } = tick(lead(3950140), "2026-03-10T11:00:00+01:00", "2026-03-10T12:00:00+01:00");
    expect(l.pedestrian.progress).toBeCloseTo(0.05 + 60 / 240);
    expect(l.pedestrian.lane).toBe("RED");
    expect(events).toEqual([{ type: "SUFFERING_STARTED", leadId: 3950140, sufferingType: "CLASSIQUE" }]);
    expect(l.pedestrian.sufferingBadge).toBe(true);
    expect(l.journal[0]).toMatchObject({ kind: "LEAD_SUFFERING", suffering: true });
    valid(l);
  });

  it("colore le couloir vert puis orange", () => {
    expect(tick(lead(3950140), "2026-03-10T11:00:00+01:00", "2026-03-10T11:05:00+01:00").lead.pedestrian.lane).toBe("GREEN");
    expect(tick(lead(3950140), "2026-03-10T11:00:00+01:00", "2026-03-10T11:30:00+01:00").lead.pedestrian.lane).toBe("ORANGE");
  });

  it("gèle le piéton hors horaires et quand la fiche est ouverte", () => {
    const l = lead(3950140);
    expect(tick(l, "2026-03-10T12:00:00+01:00", "2026-03-10T14:00:00+01:00").lead.pedestrian.progress).toBe(0.05);
    expect(tick(l, "2026-03-10T11:00:00+01:00", "2026-03-10T11:50:00+01:00", [3950140]).lead.pedestrian.progress).toBe(0.05);
  });

  it("évapore définitivement le piéton à 100 %", () => {
    const { lead: l, events } = tick(lead(3918279), "2026-03-10T11:00:00+01:00", "2026-03-10T12:00:00+01:00");
    expect(l).toMatchObject({ status: "EVAPORE", isAccessibleInLms: false, pedestrian: { lane: "EVAPORATED", progress: 1 } });
    expect(events).toContainEqual({ type: "EVAPORATED", leadId: 3918279, infomediaryId: "site-internet-chopard" });
    valid(l);
    expect(tick(l, "2026-03-10T12:00:00+01:00", "2026-03-11T12:00:00+01:00").lead).toBe(l);
    expect(() => recordContactAttempt(l, { at: "2026-03-10T12:05:00+01:00", channel: "APPEL", outcome: "JOINT" }, "karim-belaid")).toThrow(/verrouillé/);
  });

  it("garde le client en Salle d'Attente puis le relâche avec [S] si le RDV n'a pas de suite", () => {
    const l = lead(3950155); // Salle d'Attente jusqu'à 15:00
    const waiting = tick(l, "2026-03-10T11:00:00+01:00", "2026-03-10T12:00:00+01:00").lead;
    expect(waiting.pedestrian).toMatchObject({ lane: "WAITING_ROOM", progress: 0.3 });
    const { lead: out, events } = tick(waiting, "2026-03-10T14:00:00+01:00", "2026-03-10T16:30:00+01:00");
    expect(events.map((e) => e.type)).toEqual(["RELEASED_FROM_WAITING_ROOM", "SUFFERING_STARTED"]);
    expect(out.pedestrian).toMatchObject({ lane: "RED", waitingRoomUntil: null, sufferingBadge: true });
    expect(out.pedestrian.progress).toBeCloseTo(0.3 + 90 / 240);
    expect(out.suffering.currentType).toBe("SUR_RDV");
    valid(out);
  });

  it("garde la souffrance en cours même si une autre situation apparaît", () => {
    const l = { ...lead(3918434), callbacks: [{ id: "c", dueAt: "2026-03-10T09:00:00+01:00", comment: "", createdBy: "karim-belaid", status: "PLANIFIE" as const }] };
    expect(tick(l, "2026-03-10T11:00:00+01:00", "2026-03-10T11:10:00+01:00").lead.suffering.currentType).toBe("CLASSIQUE");
  });

  it("ralentit la fuite d'un lead pris en charge par E-MILY", () => {
    const fast = tick({ ...call("VN")!, emily: null }, "2026-03-10T11:00:00+01:00", "2026-03-10T11:20:00+01:00").lead;
    const slow = tick(call("VN")!, "2026-03-10T11:00:00+01:00", "2026-03-10T11:20:00+01:00").lead;
    expect(slow.pedestrian.progress).toBeCloseTo(fast.pedestrian.progress / 2);
  });

  it("traite toute la rue et compte les leads en péril", () => {
    const { leads: out, events } = tickStreet(leads(), { config: cfg, fromMs: t("2026-03-10T11:00:00+01:00"), toMs: t("2026-03-10T12:00:00+01:00") });
    expect(out).toHaveLength(6);
    expect(events.length).toBeGreaterThan(0);
    expect(countLeadsAtRisk(out)).toBe(out.filter((l) => l.isAccessibleInLms && ["ORANGE", "RED"].includes(l.pedestrian.lane)).length);
    expect(countLeadsAtRisk(out)).toBeGreaterThan(0);
  });
});

describe("Salle d'Attente Sécurisée", () => {
  const ctx = { config: cfg, nowMs: t("2026-03-10T11:00:00+01:00") };

  it("un rappel futur valide sécurise le client et résout la souffrance", () => {
    const r = scheduleFutureTask(lead(3918279), { kind: "CALLBACK", id: "cb2", dueMs: t("2026-03-11T10:00:00+01:00"), memberId: "karim-belaid", comment: "Rappel estimation" }, ctx);
    expect(r.secured).toBe(true);
    expect(r.lead.pedestrian).toMatchObject({ lane: "WAITING_ROOM", sufferingBadge: false });
    expect(r.lead.suffering.active).toBe(false);
    expect(r.lead.callbacks.map((c) => c.status)).toEqual(["DEPASSE", "PLANIFIE"]);
    expect(r.lead.journal[0]).toMatchObject({ kind: "CALLBACK_PLANNED", comment: "Rappel estimation" });
    valid(r.lead);
  });

  it("refuse la Salle d'Attente sur un jour fermé ou un jour de repos du vendeur", () => {
    const sunday = scheduleFutureTask(lead(3918279), { kind: "CALLBACK", id: "x", dueMs: t("2026-03-15T10:00:00+01:00"), memberId: "karim-belaid", comment: "" }, ctx);
    expect(sunday.secured).toBe(false);
    expect(sunday.issues.map((i) => i.code)).toEqual(["CLOSED_DAY"]);
    expect(sunday.lead.suffering.active).toBe(true);
    const rest = scheduleFutureTask(lead(3918279), { kind: "CALLBACK", id: "y", dueMs: t("2026-03-17T10:00:00+01:00"), memberId: "karim-belaid", comment: "" }, ctx);
    expect(rest.issues.map((i) => i.code)).toEqual(["SELLER_REST_DAY"]);
  });

  it("un RDV en collision n'est pas sécurisé ; un RDV libre passe le lead en RDV à confirmer", () => {
    const existing = [{ id: "a", kind: "APPOINTMENT" as const, leadId: 1, memberId: "marc-vidal", concessionId: "citroen-grasse", startMs: t("2026-03-11T15:00:00+01:00"), durationMinutes: 60, appointmentType: "SUR_PLACE" as const }];
    const task = { kind: "APPOINTMENT" as const, id: "r", dueMs: t("2026-03-11T15:30:00+01:00"), memberId: "marc-vidal", comment: "", durationMinutes: 30, appointmentType: "SUR_PLACE" as const };
    expect(scheduleFutureTask(lead(3918434), task, { ...ctx, existingPlanning: existing }).issues[0]!.code).toBe("COLLISION");
    const ok = scheduleFutureTask(lead(3918434), { ...task, dueMs: t("2026-03-11T17:00:00+01:00") }, { ...ctx, existingPlanning: existing });
    expect(ok.lead.status).toBe("RENDEZ_VOUS_A_CONFIRMER");
    expect(ok.lead.appointments[0]).toMatchObject({ type: "SUR_PLACE", durationMinutes: 30, confirmed: false });
    const defaults = scheduleFutureTask(lead(3918434), { kind: "APPOINTMENT", id: "d", dueMs: t("2026-03-12T10:00:00+01:00"), memberId: "karim-belaid", comment: "" }, ctx);
    expect(defaults.lead.appointments[0]).toMatchObject({ type: "SUR_PLACE", durationMinutes: 60 });
    expect(defaults.lead.journal[0]!.comment).toBeNull();
  });
});

describe("prise en charge", () => {
  it("coordonnées masquées : seul un appel via le SVI est possible", () => {
    const l = lead(3950112);
    expect(areCoordinatesMasked(l)).toBe(true);
    expect(() => recordContactAttempt(l, { at: "2026-03-10T11:05:00+01:00", channel: "APPEL", outcome: "JOINT" }, "nadia-roux")).toThrow(/via le SVI/);
    expect(() => recordContactAttempt(l, { at: "2026-03-10T11:05:00+01:00", channel: "SMS", outcome: "ENVOYE", viaSvi: true }, "nadia-roux")).toThrow(/réservé aux appels/);
    expect(() => recordContactAttempt(lead(3950140), { at: "2026-03-10T11:05:00+01:00", channel: "APPEL", outcome: "JOINT", viaSvi: true }, "nadia-roux")).toThrow(/réservé aux appels/);
  });

  it("un appel SVI sans réponse ne débloque rien ; un appel abouti débloque et résout la souffrance SVI", () => {
    const l = lead(3950112);
    const missed = recordContactAttempt(l, { at: "2026-03-10T11:05:00+01:00", channel: "APPEL", outcome: "PAS_DE_REPONSE", viaSvi: true }, "nadia-roux");
    expect(missed.svi!.coordinatesUnlocked).toBe(false);
    expect(missed.suffering.currentType).toBe("SVI");
    expect(missed.journal[0]!.title).toBe("APPEL VIA LE SVI");
    const out = recordContactAttempt(missed, { at: "2026-03-10T11:10:00+01:00", channel: "APPEL", outcome: "JOINT", viaSvi: true }, "nadia-roux");
    expect(out.svi).toEqual({ sviId: "svi-annonces-vo", coordinatesUnlocked: true, unlockedAt: "2026-03-10T11:10:00+01:00" });
    expect(out.suffering.active).toBe(false);
    expect(out.journal[0]!.comment).toBe("JOINT : coordonnées débloquées");
    expect(out.firstHandledAt).toBe("2026-03-10T10:05:00.000Z");
    expect(recordContactAttempt(out, { at: "2026-03-10T11:20:00+01:00", channel: "SMS", outcome: "ENVOYE" }, "nadia-roux").contactAttempts).toHaveLength(3);
    valid(out);
  });

  it("masque les coordonnées du client tant que le SVI n'a pas été utilisé", () => {
    const l = lead(3950112);
    expect(visibleClient(l)).toMatchObject({ lastName: "Garnier", email: null, mobilePhone: null, address: "" });
    const unlocked = { ...l, svi: { ...l.svi!, coordinatesUnlocked: true, unlockedAt: "2026-03-10T11:10:00+01:00" } };
    expect(visibleClient(unlocked).mobilePhone).toBe("+33 6 00 00 00 14");
    const plain = lead(3950140);
    expect(visibleClient(plain)).toBe(plain.client);
  });

  it("tombe en souffrance SVI après le délai du SVI, pas en souffrance classique", () => {
    const fresh = { ...lead(3950112), suffering: { active: false, currentType: null, since: null, history: [] }, pedestrian: { ...lead(3950112).pedestrian, sufferingBadge: false } };
    expect(detectSuffering(fresh, cfg, t("2026-03-10T10:45:00+01:00"))).toBeNull();
    expect(detectSuffering(fresh, cfg, t("2026-03-10T10:50:00+01:00"))).toBe("SVI");
    const unlocked = { ...fresh, firstHandledAt: null, svi: { ...fresh.svi!, coordinatesUnlocked: true, unlockedAt: "2026-03-10T10:30:00+01:00" } };
    expect(detectSuffering(unlocked, cfg, t("2026-03-10T10:50:00+01:00"))).toBeNull();
  });

  it("une tentative ne résout pas une souffrance sur rappel", () => {
    const out = recordContactAttempt(lead(3918279), { at: "2026-03-10T11:05:00+01:00", channel: "SMS", outcome: "ENVOYE" }, "karim-belaid");
    expect(out.suffering.currentType).toBe("SUR_RAPPEL");
    expect(out.firstHandledAt).toBe(lead(3918279).firstHandledAt);
  });
});

describe("SVI de mise en relation", () => {
  it("rattache les leads des infomédiaires concernés", () => {
    expect(sviOf(cfg, "leboncoin")!.id).toBe("svi-annonces-vo");
    expect(sviOf(cfg, "spoticar")).toBeNull();
    expect(initialSviState(cfg, "la-centrale")).toEqual({ sviId: "svi-annonces-vo", coordinatesUnlocked: false, unlockedAt: null });
    expect(initialSviState(cfg, "customer-first")).toBeNull();
    const ghost = { ...lead(3950112), svi: { sviId: "inconnu", coordinatesUnlocked: false, unlockedAt: null } };
    expect(() => detectSuffering(ghost, cfg, t("2026-03-10T11:00:00+01:00"))).toThrow(/SVI inconnu/);
  });
});

describe("E-MILY, callbot de débordement", () => {
  const carpentras = cfg.concessions.find((c) => c.id === "peugeot-carpentras")!;

  it("crée un lead E-MILY à traiter par les vendeurs", () => {
    const l = call("VN", 1)!;
    expect(l.campaign).toMatchObject({ infomediaryId: "e-mily", label: "APPELS E-MILY (APPELS NON DÉCROCHÉS)" });
    expect(l.pedestrian.portalInfomediaryId).toBe("e-mily");
    expect(infomediaryTypeOf(cfg, "e-mily")).toBe("CALLBOT_DEBORDEMENT");
    expect(l.journal.map((e) => e.title)).toEqual(["APPEL PRIS EN CHARGE PAR E-MILY", "LEAD E-MILY : APPEL NON DÉCROCHÉ"]);
    expect(l).toMatchObject({ assignedMemberId: null, svi: null, emily: { qualified: true, summary: "Projet VN, rappel souhaité" } });
    expect(l.client.receptivity).toBe("WARM");
    valid(l);
  });

  it("pré-qualifie les occasions, prend un message à l'atelier, laisse filer le reste", () => {
    expect(call("VO")!.emily!.qualified).toBe(true);
    const atelier = call("ATELIER")!;
    expect(atelier.emily).toEqual({ qualified: false, summary: "" });
    expect(atelier.client.receptivity).toBe("NC");
    expect(atelier.journal[0]!.comment).toBe("Message pris");
    expect(call("AUTRE")).toBeNull();
    expect(call("PRO")).toBeNull();
    expect(emilyTakeover({ ...carpentras, emily: { ...carpentras.emily, enabled: false } }, "VO").takesCall).toBe(false);
  });

  it("refuse un univers fermé", () => {
    const closed = structuredClone(cfg);
    closed.concessions[1]!.openUnivers = ["VN"];
    expect(() => createEmilyLead(closed, { id: 1, concessionId: "peugeot-carpentras", univers: "VO", nowMs: 0, callerPhone: "x", campaignNumber: 1 })).toThrow(/fermé/);
  });

  it("pénalise la réceptivité si la phrase d'accroche contient « ? »", () => {
    const bad = structuredClone(cfg);
    bad.concessions[1]!.emily.perUnivers.OCCASION!.hookPhrase = "Bonjour, que puis-je pour vous ?";
    const l = createEmilyLead(bad, { id: 1, concessionId: "peugeot-carpentras", univers: "VO", nowMs: 0, callerPhone: "x", campaignNumber: 1 })!;
    expect(l.client.receptivity).toBe("COLD");
    expect(degradeReceptivity("HOT")).toBe("WARM");
    expect(degradeReceptivity("NC")).toBe("COLD");
  });
});


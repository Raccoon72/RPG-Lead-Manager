import { describe, expect, it } from "vitest";
import { DialogueArchetypeSchema } from "../../schemas/dialogue";
import { ScenarioPresetSchema } from "../../schemas/scenario-preset";
import { DIALOGUE_ARCHETYPES, DIALOGUE_ARCHETYPE_IDS } from "../dialogues";
import { ONBOARDING_JUNIOR } from "../onboarding-junior";
import { PLAQUE_PACA_DETOX, SCHOOL_LEAD_ID } from "../plaque-paca-detox";

describe("dialogues", () => {
  it("contient exactement les 8 archétypes attendus", () => {
    expect(DIALOGUE_ARCHETYPE_IDS).toEqual([
      "reprise-surevaluee",
      "annonce-vendue-rebond-stock",
      "chasseur-de-remise",
      "repondeur",
      "transfert-inter-concession",
      "acheteur-distance-visio",
      "fin-de-loa",
      "erreur-atelier",
    ]);
  });

  it("donne 3 postures à chaque appel décroché et un combo omnicanal au répondeur", () => {
    for (const a of DIALOGUE_ARCHETYPES) {
      expect(DialogueArchetypeSchema.safeParse(a).success).toBe(true);
      if (a.kind === "LIVE_CALL") expect(a.postures).toHaveLength(3);
      else expect(a.requiredCombo.length).toBeGreaterThanOrEqual(2);
    }
    expect(DIALOGUE_ARCHETYPES.filter((a) => a.kind === "VOICEMAIL").map((a) => a.id)).toEqual(["repondeur"]);
  });

  it("fait de la meilleure posture la plus rentable", () => {
    for (const a of DIALOGUE_ARCHETYPES) {
      if (a.kind !== "LIVE_CALL") continue;
      const best = a.postures.find((p) => p.id === a.bestPostureId)!;
      expect(Math.max(...a.postures.map((p) => p.scoreDelta))).toBe(best.scoreDelta);
    }
  });
});

describe("preset Plaque PACA detox", () => {
  const p = PLAQUE_PACA_DETOX;

  it("revalide sans erreur", () => {
    expect(ScenarioPresetSchema.safeParse(p).success).toBe(true);
  });

  it("couvre Citroën Grasse, Peugeot Carpentras et Peugeot Orange", () => {
    expect(p.config.concessions.map((c) => c.label)).toEqual(["Citroën Grasse", "Peugeot Carpentras", "Peugeot Orange"]);
  });

  it("rattache LeBonCoin et La Centrale au SVI, et E-MILY à Carpentras", () => {
    expect(p.config.svi.map((s) => s.infomediaryIds)).toEqual([["leboncoin", "la-centrale"]]);
    expect(p.config.concessions.find((c) => c.id === "peugeot-carpentras")!.emily.infomediaryId).toBe("e-mily");
    const masked = p.initialLeads.filter((l) => l.svi && !l.svi.coordinatesUnlocked).map((l) => l.id);
    expect(masked).toEqual([3950112]);
  });

  it("refuse un lead dont le bloc SVI ne correspond pas à son infomédiaire", () => {
    const raw = structuredClone(p);
    raw.initialLeads.find((l) => l.id === 3950140)!.campaign.infomediaryId = "leboncoin";
    expect(ScenarioPresetSchema.safeParse(raw).error!.issues.map((i) => i.message)).toEqual(["Lead 3950140 : bloc SVI attendu svi-annonces-vo (infomédiaire leboncoin)"]);
  });

  it("a des parcours VN et VO", () => {
    expect(p.config.orderGiverJourneys.map((j) => j.univers)).toEqual(expect.arrayContaining(["VN", "VO"]));
  });

  it("met en jeu les 5 bots IA", () => {
    const archetypes = p.config.team.flatMap((m) => (m.bot ? [m.bot.archetype] : [])).sort();
    expect(archetypes).toEqual(["CHERRY_PICKER", "FOLLOWUP_HOARDER", "OVERWHELMED", "PROTOCOL_SKIPPER", "STOCK_BLIND"]);
  });

  it("place la fiche école #3918279 en double souffrance, actuellement sur rappel", () => {
    const lead = p.initialLeads.find((l) => l.id === SCHOOL_LEAD_ID)!;
    expect(lead.status).toBe("A_RAPPELER_PAR_LE_VENDEUR");
    expect(lead.suffering.active).toBe(true);
    expect(lead.suffering.currentType).toBe("SUR_RAPPEL");
    expect(lead.suffering.history).toHaveLength(2);
    expect(lead.journal.filter((e) => e.kind === "LEAD_SUFFERING")).toHaveLength(2);
    expect(lead.callbacks[0]!.status).toBe("DEPASSE");
    expect(lead.campaign).toMatchObject({ label: "LEADS SANS PDV", campaignNumber: 40729 });
    expect(lead.tradeIn).toMatchObject({ brand: "VOLKSWAGEN", model: "polo", mileage: 75000 });
    expect(lead.pedestrian).toMatchObject({ lane: "RED", sufferingBadge: true });
  });

  it("couvre les 5 types de souffrance ou leurs préconditions dans les leads initiaux", () => {
    const types = new Set(p.initialLeads.flatMap((l) => l.suffering.history.map((h) => h.type)));
    expect([...types].sort()).toEqual(["CLASSIQUE", "PROPOSITION", "SUR_RAPPEL", "SVI"]);
    // SUR_RDV : le RDV à confirmer en Salle d'Attente en est la précondition.
    expect(p.initialLeads.some((l) => l.pedestrian.lane === "WAITING_ROOM" && l.appointments.length > 0)).toBe(true);
  });

  it("garde un stock jamais connecté", () => {
    expect(p.config.syntheticStock.connected).toBe(false);
  });
});

describe("preset Onboarding Junior", () => {
  const p = ONBOARDING_JUNIOR;

  it("est mono-site et sans SVI", () => {
    expect(p.config.concessions).toHaveLength(1);
    expect(p.config.svi).toHaveLength(0);
  });

  it("débloque les fonctionnalités de façon cumulative", () => {
    for (let i = 1; i < p.progression.length; i++) {
      const prev = p.progression[i - 1]!.features;
      const curr = p.progression[i]!.features;
      expect(curr).toEqual(expect.arrayContaining(prev));
      expect(curr.length).toBeGreaterThan(prev.length);
    }
  });

  it("n'utilise que des archétypes de dialogue existants", () => {
    for (const id of p.dialogueArchetypeIds) expect(DIALOGUE_ARCHETYPE_IDS).toContain(id);
  });
});

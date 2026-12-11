import { describe, expect, it } from "vitest";
import { UpyourleadsTenantConfigSchema, type UpyourleadsTenantConfig } from "../upyourleads-config";
import { PLAQUE_PACA_DETOX } from "../../presets/plaque-paca-detox";

const base = (): UpyourleadsTenantConfig => structuredClone(PLAQUE_PACA_DETOX.config);
const messages = (cfg: unknown) => {
  const r = UpyourleadsTenantConfigSchema.safeParse(cfg);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe("UpyourleadsTenantConfigSchema", () => {
  it("accepte le preset Plaque PACA", () => {
    expect(messages(base())).toEqual([]);
  });

  it("refuse une phrase d'accroche E-MILY contenant « ? »", () => {
    const cfg = base();
    cfg.concessions[1]!.emily.perUnivers.NEUF!.hookPhrase = "Bonjour, que puis-je pour vous ?";
    expect(messages(cfg).join()).toMatch(/ne doit pas contenir/);
  });

  it("refuse des créneaux horaires qui se chevauchent", () => {
    const cfg = base();
    cfg.concessions[0]!.openingHours.MON = [
      { open: "09:00", close: "13:00" },
      { open: "12:00", close: "19:00" },
    ];
    expect(messages(cfg).join()).toMatch(/chevaucher/);
  });

  it("refuse un SVI rattaché à un infomédiaire inconnu ou déjà rattaché", () => {
    const unknown = base();
    unknown.svi[0]!.infomediaryIds.push("inconnu");
    expect(messages(unknown).join()).toMatch(/Infomédiaire inconnu : inconnu/);
    const twice = base();
    twice.svi.push({ ...twice.svi[0]!, id: "svi-bis", infomediaryIds: ["leboncoin"] });
    expect(messages(twice).join()).toMatch(/leboncoin est déjà rattaché au SVI svi-annonces-vo/);
    const dup = base();
    dup.svi.push({ ...dup.svi[0]!, infomediaryIds: ["spoticar"] });
    expect(messages(dup).join()).toMatch(/Doublon : svi-annonces-vo/);
  });

  it("exige un infomédiaire CALLBOT_DEBORDEMENT quand E-MILY est actif", () => {
    const missing = base();
    missing.concessions[1]!.emily.infomediaryId = null;
    expect(messages(missing).join()).toMatch(/CALLBOT_DEBORDEMENT/);
    const wrong = base();
    wrong.concessions[1]!.emily.infomediaryId = "leboncoin";
    expect(messages(wrong).join()).toMatch(/CALLBOT_DEBORDEMENT/);
    const off = base();
    off.concessions[1]!.emily.enabled = false;
    off.concessions[1]!.emily.infomediaryId = null;
    expect(messages(off)).toEqual([]);
  });

  it("exige une cellule de souffrance pour chaque univers ouvert × type utilisé", () => {
    const cfg = base();
    cfg.sufferingMatrix.cells = cfg.sufferingMatrix.cells.filter((c) => !(c.univers === "VO" && c.infomediaryType === "LABEL_VO"));
    expect(messages(cfg).join()).toMatch(/Cellule de souffrance manquante : VO × LABEL_VO/);
  });

  it("refuse une évaporation antérieure à la souffrance", () => {
    const cfg = base();
    cfg.sufferingMatrix.cells[0]!.minutesBeforeEvaporation = cfg.sufferingMatrix.cells[0]!.minutesBeforeSuffering;
    expect(messages(cfg).join()).toMatch(/évaporation/);
  });

  it("interdit de connecter le stock réel", () => {
    const cfg = base() as unknown as { syntheticStock: { connected: boolean } };
    cfg.syntheticStock.connected = true;
    expect(messages(cfg).length).toBeGreaterThan(0);
  });

  it("exige un parcMix qui somme à 1", () => {
    const cfg = base();
    cfg.syntheticStock.parcMix.VO = 0.9;
    expect(messages(cfg).join()).toMatch(/parcMix/);
  });

  it("refuse un membre rattaché à une concession inconnue", () => {
    const cfg = base();
    cfg.team[0]!.concessionIds = ["inconnue"];
    expect(messages(cfg).join()).toMatch(/Concession inconnue : inconnue/);
  });

  it("refuse un archétype de bot hors liste", () => {
    const cfg = base() as unknown as { team: { bot: unknown }[] };
    cfg.team[0]!.bot = { archetype: "LAZY", intensity: 0.5 };
    expect(messages(cfg).length).toBeGreaterThan(0);
  });
});

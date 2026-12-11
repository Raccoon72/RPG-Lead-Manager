import { describe, expect, it } from "vitest";
import { advanceClock, createClock } from "../clock-and-schedule";
import { createRng } from "../random";
import {
  TEMPTATIONS,
  applyComposureDelta,
  canTakeTemptation,
  composureLevel,
  createComposure,
  decayComposure,
  isLmsLocked,
  nextPastryPopupAt,
  takeTemptation,
} from "../showroom-distractions";

const MIN = 60_000;

describe("tentations", () => {
  it("couvre les 5 tentations avec verrou de 3-4 s et vortex de 10-40 min", () => {
    expect(Object.keys(TEMPTATIONS).sort()).toEqual(["CAFE", "COLLEGUE_BAVARD", "PARC_VO", "SMARTPHONE", "VIENNOISERIES"]);
    for (const s of Object.values(TEMPTATIONS)) {
      expect(s.lockMs).toBeGreaterThanOrEqual(3000);
      expect(s.lockMs).toBeLessThanOrEqual(4000);
      expect(s.vortexMinutes).toBeGreaterThanOrEqual(10);
      expect(s.vortexMinutes).toBeLessThanOrEqual(40);
    }
  });

  it("remonte le Sang-Froid, verrouille l'outil et déclenche le Vortex", () => {
    const r = takeTemptation(createComposure(40), "COLLEGUE_BAVARD", { simMs: 0, realMs: 1000, leadsAtRisk: 3 });
    expect(r).toMatchObject({ vortexMinutes: 40, lockedUntilRealMs: 5000, controlledBreak: false, composureDelta: 10 });
    expect(r.state).toMatchObject({ composure: 50, riskyBreaks: 1, controlledBreaks: 0, score: 0 });
    expect(isLmsLocked(r.state, 4999)).toBe(true);
    expect(isLmsLocked(r.state, 5000)).toBe(false);
    expect(advanceClock(createClock(0), r.vortexMinutes).nowMs).toBe(40 * MIN);
  });

  it("accorde la Pause Maîtrisée quand aucun lead n'est en péril", () => {
    const r = takeTemptation(createComposure(50), "CAFE", { simMs: 0, realMs: 0, leadsAtRisk: 0 });
    expect(r.controlledBreak).toBe(true);
    expect(r.state).toMatchObject({ composure: 75, controlledBreaks: 1, score: 50 });
  });

  it("refuse pendant le verrou et pendant le délai de récupération", () => {
    const s = takeTemptation(createComposure(), "SMARTPHONE", { simMs: 0, realMs: 0, leadsAtRisk: 1 }).state;
    expect(canTakeTemptation(s, "CAFE", { simMs: 0, realMs: 1000 })).toBe("LOCKED");
    expect(canTakeTemptation(s, "SMARTPHONE", { simMs: 10 * MIN, realMs: 10_000 })).toBe("COOLDOWN");
    expect(canTakeTemptation(s, "SMARTPHONE", { simMs: 20 * MIN, realMs: 10_000 })).toBeNull();
    expect(() => takeTemptation(s, "CAFE", { simMs: 0, realMs: 1000, leadsAtRisk: 0 })).toThrow(/LOCKED/);
  });
});

describe("jauge de Sang-Froid", () => {
  it("s'érode plus vite quand des leads sont en péril et reste bornée", () => {
    const s = createComposure(50);
    expect(decayComposure(s, 60, 0).composure).toBeCloseTo(44);
    expect(decayComposure(s, 60, 4).composure).toBeCloseTo(32);
    expect(decayComposure(s, 0, 4)).toBe(s);
    expect(decayComposure(s, 10_000, 10).composure).toBe(0);
    expect(applyComposureDelta(s, 500).composure).toBe(100);
    expect(createComposure(150).composure).toBe(100);
  });

  it("donne un niveau lisible", () => {
    expect(composureLevel(80)).toBe("SEREIN");
    expect(composureLevel(45)).toBe("TENDU");
    expect(composureLevel(10)).toBe("AU_BORD");
  });

  it("programme les pop-ups Viennoiseries entre 45 et 90 min", () => {
    const rng = createRng(7);
    for (let i = 0; i < 50; i++) {
      const d = nextPastryPopupAt(rng, 0) / MIN;
      expect(d).toBeGreaterThanOrEqual(45);
      expect(d).toBeLessThanOrEqual(90);
    }
  });
});

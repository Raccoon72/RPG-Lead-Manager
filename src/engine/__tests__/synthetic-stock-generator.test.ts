import { describe, expect, it } from "vitest";
import {
  BRAND_CATALOG,
  computeStockStatistics,
  findBrand,
  generateConcessionStock,
  generateSyntheticStock,
  normalizeBrand,
  priceFor,
} from "../synthetic-stock-generator";
import { createRng, hashString } from "../random";
import { config, t } from "./fixtures";

const AS_OF = t("2026-03-10T11:00:00+01:00");

describe("dictionnaire de marques", () => {
  it("contient 20 marques distinctes avec des modèles", () => {
    expect(BRAND_CATALOG).toHaveLength(20);
    expect(new Set(BRAND_CATALOG.map((b) => b.label)).size).toBe(20);
    for (const b of BRAND_CATALOG) expect(b.models.length).toBeGreaterThan(0);
  });

  it("retrouve une marque quelle que soit la graphie", () => {
    expect(normalizeBrand("Citroën")).toBe("CITROEN");
    expect(findBrand("mercedes benz")?.label).toBe("MERCEDES-BENZ");
    expect(findBrand("Lada")).toBeUndefined();
  });

  it("calcule des prix VN > VD > VO bornés par le profil", () => {
    const range = [1000, 100000] as const;
    expect(priceFor("VN", 30000, 0, 0, range)).toBe(30000);
    expect(priceFor("VD", 30000, 0, 5000, range)).toBe(25500);
    expect(priceFor("VO", 30000, 5, 60000, range)).toBeLessThan(25500);
    expect(priceFor("VO", 30000, 10, 200000, [6000, 9000])).toBe(6000);
  });
});

describe("générateur de faux parc", () => {
  const cfg = config();
  const stock = generateSyntheticStock(cfg, AS_OF);

  it("est déterministe pour un même seed", () => {
    expect(generateSyntheticStock(cfg, AS_OF)).toEqual(stock);
    const other = { ...cfg, syntheticStock: { ...cfg.syntheticStock, seed: 1 } };
    expect(generateSyntheticStock(other, AS_OF)).not.toEqual(stock);
  });

  it("crée le parc de chaque concession avec les proportions du profil", () => {
    const p = cfg.syntheticStock;
    for (const c of cfg.concessions) {
      const list = stock.filter((v) => v.concessionId === c.id);
      expect(list).toHaveLength(p.vehiclesPerConcession);
      expect(list.filter((v) => v.associatedLeadsCount === 0)).toHaveLength(Math.round(p.vehiclesPerConcession * p.shareWithoutLead));
      expect(list.filter((v) => v.daysInStock > 180)).toHaveLength(Math.round(p.vehiclesPerConcession * p.shareOver180Days));
      expect(list.filter((v) => v.isJustSoldTrap)).toHaveLength(p.soldThisMorningTraps);
      expect(list.filter((v) => v.isJustSoldTrap).every((v) => v.parc === "VO")).toBe(true);
      expect(list.filter((v) => v.parc === "VN")).toHaveLength(Math.round(p.vehiclesPerConcession * p.parcMix.VN));
    }
  });

  it("limite VN/VD aux marques de la concession et reprend du multi-marques en VO", () => {
    const grasse = stock.filter((v) => v.concessionId === "citroen-grasse");
    expect(grasse.filter((v) => v.parc !== "VO").every((v) => v.brand === "CITROEN")).toBe(true);
    const multi = grasse.filter((v) => v.isMultiBrandTradeIn);
    expect(multi.length).toBeGreaterThan(0);
    expect(multi.every((v) => v.parc === "VO" && v.brand !== "CITROEN")).toBe(true);
  });

  it("produit des véhicules cohérents", () => {
    for (const v of stock) {
      const model = findBrand(v.brand)!.models.find((m) => m.name === v.model)!;
      expect(model.energies).toContain(v.energy);
      expect(model.gearboxes).toContain(v.gearbox);
      const [min, max] = cfg.syntheticStock.priceRangeEur[v.parc];
      expect(v.priceEur).toBeGreaterThanOrEqual(min);
      expect(v.priceEur).toBeLessThanOrEqual(max);
      if (v.parc === "VN") expect(v.registration).toBeNull();
      else expect(v.registration).toMatch(/^[A-Z]{2}-\d{3}-[A-Z]{2}$/);
      expect(v.destockingPriority).toBe(false);
    }
    expect(new Set(stock.map((v) => v.id)).size).toBe(stock.length);
  });

  it("bascule sur tout le catalogue si la marque est inconnue et gère le cas sans VO", () => {
    const c = { ...cfg.concessions[0]!, id: "x", brands: ["MARQUE INCONNUE"] };
    const profile = { ...cfg.syntheticStock, vehiclesPerConcession: 10, parcMix: { VN: 1, VD: 0, VO: 0 }, soldThisMorningTraps: 2 };
    const list = generateConcessionStock(c, profile, AS_OF);
    expect(list.every((v) => v.parc === "VN")).toBe(true);
    expect(list.filter((v) => v.isJustSoldTrap)).toHaveLength(2);
  });

  it("garde l'énergie du modèle si aucune énergie du profil ne correspond", () => {
    const c = { ...cfg.concessions[0]!, brands: ["TESLA"] };
    const profile = { ...cfg.syntheticStock, vehiclesPerConcession: 5, parcMix: { VN: 1, VD: 0, VO: 0 }, fuels: ["DIESEL" as const] };
    expect(generateConcessionStock(c, profile, AS_OF).every((v) => v.energy === "ELECTRIQUE")).toBe(true);
  });
});

describe("statistiques de stock", () => {
  it("reproduit le tableau Statistiques globales", () => {
    const rows = computeStockStatistics(generateSyntheticStock(config(), AS_OF));
    const total = rows.find((r) => r.label === "TOTAL")!;
    expect(total.total).toBe(420);
    expect(total.withoutLead + total.withLead).toBe(420);
    expect(total.pctWithoutLead + total.pctWithLead).toBeCloseTo(100, 1);
    expect(computeStockStatistics([])[3]).toMatchObject({ total: 0, pctWithoutLead: 0 });
  });
});

describe("random", () => {
  it("est reproductible et refuse pick() vide", () => {
    expect(createRng(1).next()).toBe(createRng(1).next());
    expect(hashString("a")).not.toBe(hashString("b"));
    expect(() => createRng(1).pick([])).toThrow();
    expect(createRng(2).shuffle([1, 2, 3]).sort()).toEqual([1, 2, 3]);
  });
});

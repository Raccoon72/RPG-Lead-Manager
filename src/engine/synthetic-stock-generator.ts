/**
 * Faux parc auto-généré. Le stock réel n'est JAMAIS connecté ni importé :
 * tout est dérivé de `syntheticStock` (seed) et des marques des concessions.
 */
import type { Fuel, Parc } from "../schemas/common";
import type { Concession, SyntheticStockProfile, UpyourleadsTenantConfig } from "../schemas/upyourleads-config";
import { DAY_MS } from "./clock-and-schedule";
import { createRng, hashString, type Rng } from "./random";

export type Gearbox = "MANUELLE" | "AUTOMATIQUE";

export interface ModelSpec {
  name: string;
  energies: readonly Fuel[];
  gearboxes: readonly Gearbox[];
  /** Prix catalogue VN indicatif (€ TTC, ordre de grandeur 2025-2026). */
  priceVnEur: number;
}

export interface BrandSpec {
  label: string;
  models: readonly ModelSpec[];
}

const M = (name: string, priceVnEur: number, energies: Fuel[], gearboxes: Gearbox[] = ["MANUELLE", "AUTOMATIQUE"]): ModelSpec => ({
  name,
  priceVnEur,
  energies,
  gearboxes,
});
const AUTO: Gearbox[] = ["AUTOMATIQUE"];

/**
 * 20 grandes marques vendues en France. Prix indicatifs arrondis, non contractuels :
 * ils ne servent qu'à rendre le faux parc plausible.
 */
export const BRAND_CATALOG: readonly BrandSpec[] = [
  { label: "PEUGEOT", models: [M("208", 21000, ["ESSENCE", "HYBRIDE", "ELECTRIQUE"]), M("2008", 27000, ["ESSENCE", "HYBRIDE", "ELECTRIQUE"]), M("308", 32000, ["ESSENCE", "DIESEL", "HYBRIDE_RECHARGEABLE"]), M("3008", 38000, ["HYBRIDE", "HYBRIDE_RECHARGEABLE", "ELECTRIQUE"], AUTO), M("5008", 42000, ["HYBRIDE", "HYBRIDE_RECHARGEABLE"], AUTO)] },
  { label: "RENAULT", models: [M("Clio", 19500, ["ESSENCE", "HYBRIDE", "GPL"]), M("Captur", 25000, ["ESSENCE", "HYBRIDE"]), M("Megane E-Tech", 39000, ["ELECTRIQUE"], AUTO), M("Austral", 36000, ["HYBRIDE"], AUTO)] },
  { label: "CITROEN", models: [M("C3", 17500, ["ESSENCE", "ELECTRIQUE"]), M("C4", 26000, ["ESSENCE", "DIESEL", "ELECTRIQUE"]), M("C5 Aircross", 34000, ["ESSENCE", "HYBRIDE_RECHARGEABLE"], AUTO), M("Berlingo", 27000, ["DIESEL", "ELECTRIQUE"])] },
  { label: "DACIA", models: [M("Sandero", 13000, ["ESSENCE", "GPL"]), M("Duster", 20000, ["ESSENCE", "GPL", "HYBRIDE"]), M("Jogger", 19000, ["ESSENCE", "HYBRIDE"]), M("Spring", 17000, ["ELECTRIQUE"], AUTO)] },
  { label: "TOYOTA", models: [M("Yaris", 22000, ["HYBRIDE"], AUTO), M("Yaris Cross", 27000, ["HYBRIDE"], AUTO), M("C-HR", 33000, ["HYBRIDE", "HYBRIDE_RECHARGEABLE"], AUTO), M("RAV4", 42000, ["HYBRIDE", "HYBRIDE_RECHARGEABLE"], AUTO)] },
  { label: "VOLKSWAGEN", models: [M("Polo", 21000, ["ESSENCE"]), M("Golf", 31000, ["ESSENCE", "DIESEL", "HYBRIDE_RECHARGEABLE"]), M("T-Roc", 30000, ["ESSENCE", "DIESEL"]), M("Tiguan", 40000, ["ESSENCE", "DIESEL", "HYBRIDE_RECHARGEABLE"], AUTO), M("ID.3", 38000, ["ELECTRIQUE"], AUTO)] },
  { label: "TESLA", models: [M("Model 3", 40000, ["ELECTRIQUE"], AUTO), M("Model Y", 45000, ["ELECTRIQUE"], AUTO)] },
  { label: "BMW", models: [M("Serie 1", 34000, ["ESSENCE", "DIESEL"], AUTO), M("X1", 44000, ["ESSENCE", "DIESEL", "ELECTRIQUE"], AUTO), M("Serie 3", 50000, ["DIESEL", "HYBRIDE_RECHARGEABLE"], AUTO)] },
  { label: "MERCEDES-BENZ", models: [M("Classe A", 37000, ["ESSENCE", "DIESEL"], AUTO), M("GLA", 46000, ["ESSENCE", "HYBRIDE_RECHARGEABLE"], AUTO), M("Classe C", 52000, ["DIESEL", "HYBRIDE_RECHARGEABLE"], AUTO)] },
  { label: "AUDI", models: [M("A1", 26000, ["ESSENCE"], AUTO), M("A3", 35000, ["ESSENCE", "DIESEL", "HYBRIDE_RECHARGEABLE"], AUTO), M("Q3", 44000, ["ESSENCE", "DIESEL"], AUTO)] },
  { label: "KIA", models: [M("Picanto", 15000, ["ESSENCE"]), M("Niro", 33000, ["HYBRIDE", "ELECTRIQUE"], AUTO), M("Sportage", 36000, ["HYBRIDE", "HYBRIDE_RECHARGEABLE"], AUTO)] },
  { label: "HYUNDAI", models: [M("i20", 20000, ["ESSENCE"]), M("Kona", 30000, ["HYBRIDE", "ELECTRIQUE"], AUTO), M("Tucson", 37000, ["HYBRIDE", "HYBRIDE_RECHARGEABLE"], AUTO)] },
  { label: "FORD", models: [M("Puma", 27000, ["ESSENCE", "HYBRIDE"]), M("Kuga", 37000, ["HYBRIDE", "HYBRIDE_RECHARGEABLE"], AUTO), M("Transit Custom", 40000, ["DIESEL", "ELECTRIQUE"])] },
  { label: "FIAT", models: [M("500", 17000, ["HYBRIDE", "ELECTRIQUE"]), M("Panda", 15000, ["HYBRIDE"]), M("600", 28000, ["HYBRIDE", "ELECTRIQUE"], AUTO)] },
  { label: "OPEL", models: [M("Corsa", 20000, ["ESSENCE", "ELECTRIQUE"]), M("Mokka", 26000, ["ESSENCE", "ELECTRIQUE"]), M("Astra", 30000, ["ESSENCE", "DIESEL", "HYBRIDE_RECHARGEABLE"])] },
  { label: "SKODA", models: [M("Fabia", 19000, ["ESSENCE"]), M("Octavia", 31000, ["ESSENCE", "DIESEL"]), M("Kodiaq", 42000, ["ESSENCE", "DIESEL", "HYBRIDE_RECHARGEABLE"], AUTO)] },
  { label: "NISSAN", models: [M("Juke", 24000, ["ESSENCE", "HYBRIDE"]), M("Qashqai", 32000, ["HYBRIDE"], AUTO), M("X-Trail", 41000, ["HYBRIDE"], AUTO)] },
  { label: "SEAT", models: [M("Ibiza", 18500, ["ESSENCE"]), M("Arona", 22000, ["ESSENCE"]), M("Leon", 27000, ["ESSENCE", "DIESEL", "HYBRIDE_RECHARGEABLE"])] },
  { label: "MG", models: [M("MG3", 18000, ["HYBRIDE"], AUTO), M("ZS", 23000, ["ESSENCE", "ELECTRIQUE"]), M("MG4", 33000, ["ELECTRIQUE"], AUTO)] },
  { label: "VOLVO", models: [M("EX30", 37000, ["ELECTRIQUE"], AUTO), M("XC40", 44000, ["HYBRIDE", "ELECTRIQUE"], AUTO), M("XC60", 60000, ["HYBRIDE_RECHARGEABLE"], AUTO)] },
];

/** « Citroën », « citroen » et « CITROEN » désignent la même marque. */
export function normalizeBrand(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export function findBrand(name: string): BrandSpec | undefined {
  const key = normalizeBrand(name);
  return BRAND_CATALOG.find((b) => normalizeBrand(b.label) === key);
}

/* -------------------------------------------------------------------------- */
/* Véhicule synthétique                                                       */
/* -------------------------------------------------------------------------- */

export interface SyntheticVehicle {
  id: string;
  reference: string;
  policeNumber: string;
  concessionId: string;
  location: string;
  parc: Parc;
  brand: string;
  model: string;
  energy: Fuel;
  gearbox: Gearbox;
  firstRegistrationDate: string | null;
  registration: string | null;
  mileage: number;
  priceEur: number;
  entryDate: string;
  daysInStock: number;
  associatedLeadsCount: number;
  /** Annonce encore en ligne mais véhicule vendu ce matin : déclenche le rebond. */
  isJustSoldTrap: boolean;
  /** VO repris sur une marque non distribuée par la concession. */
  isMultiBrandTradeIn: boolean;
  /** Tag encadrant « 🔥 Priorité Déstockage ». */
  destockingPriority: boolean;
}

export function priceFor(parc: Parc, priceVnEur: number, ageYears: number, mileage: number, range: readonly [number, number]): number {
  const raw = parc === "VN" ? priceVnEur : parc === "VD" ? priceVnEur * 0.85 : priceVnEur * 0.85 ** Math.max(1, ageYears) - mileage * 0.02;
  const clamped = Math.min(range[1], Math.max(range[0], raw));
  return Math.round(clamped / 10) * 10;
}

function plate(rng: Rng): string {
  const L = "ABCDEFGHJKLMNPRSTVWXYZ";
  const l = () => L[rng.int(0, L.length - 1)];
  return `${l()}${l()}-${String(rng.int(1, 999)).padStart(3, "0")}-${l()}${l()}`;
}

const isoDate = (ms: number) => new Date(ms).toISOString().slice(0, 10);

function counts(total: number, share: number): number {
  return Math.min(total, Math.max(0, Math.round(total * share)));
}

export function generateConcessionStock(concession: Concession, profile: SyntheticStockProfile, asOfMs: number): SyntheticVehicle[] {
  const rng = createRng((profile.seed ^ hashString(concession.id)) >>> 0);
  const n = profile.vehiclesPerConcession;
  const nVn = counts(n, profile.parcMix.VN);
  const nVd = Math.min(n - nVn, counts(n, profile.parcMix.VD));
  const parcs: Parc[] = Array.from({ length: n }, (_, i) => (i < nVn ? "VN" : i < nVn + nVd ? "VD" : "VO"));

  const own = concession.brands.map(findBrand).filter((b): b is BrandSpec => !!b);
  const ownBrands = own.length > 0 ? own : BRAND_CATALOG;
  const otherBrands = BRAND_CATALOG.filter((b) => !ownBrands.includes(b));

  const noLead = new Set(rng.shuffle([...Array(n).keys()]).slice(0, counts(n, profile.shareWithoutLead)));
  const dormant = new Set(rng.shuffle([...Array(n).keys()]).slice(0, counts(n, profile.shareOver180Days)));
  const voIdx = parcs.flatMap((p, i) => (p === "VO" ? [i] : []));
  const trapPool = voIdx.length >= profile.soldThisMorningTraps ? voIdx : [...Array(n).keys()];
  const traps = new Set(rng.shuffle(trapPool).slice(0, profile.soldThisMorningTraps));

  return parcs.map((parc, i) => {
    const multiBrand = parc === "VO" && otherBrands.length > 0 && rng.next() < 0.5;
    const brand = rng.pick(multiBrand ? otherBrands : ownBrands);
    const model = rng.pick(brand.models);
    const allowed = profile.fuels.filter((f) => model.energies.includes(f));
    const energy = rng.pick(allowed.length > 0 ? allowed : model.energies);
    const days = dormant.has(i) ? rng.int(181, 720) : rng.int(1, 179);
    const ageYears = parc === "VO" ? rng.int(1, 10) : 0;
    const mileage = parc === "VN" ? rng.int(0, 50) : parc === "VD" ? rng.int(500, 9000) : ageYears * rng.int(8000, 20000);
    const firstReg =
      parc === "VN"
        ? null
        : parc === "VD"
          ? isoDate(asOfMs - (days + rng.int(0, 60)) * DAY_MS)
          : isoDate(asOfMs - (ageYears * 365 + rng.int(0, 180)) * DAY_MS);
    return {
      id: `${concession.id}-${String(i + 1).padStart(4, "0")}`,
      reference: `REF-${String(hashString(`${concession.id}#${i}`) % 1_000_000).padStart(6, "0")}`,
      policeNumber: String(rng.int(300000, 499999)),
      concessionId: concession.id,
      location: concession.label,
      parc,
      brand: brand.label,
      model: model.name,
      energy,
      gearbox: rng.pick(model.gearboxes),
      firstRegistrationDate: firstReg,
      registration: parc === "VN" ? null : plate(rng),
      mileage,
      priceEur: priceFor(parc, model.priceVnEur, ageYears, mileage, profile.priceRangeEur[parc]),
      entryDate: isoDate(asOfMs - days * DAY_MS),
      daysInStock: days,
      associatedLeadsCount: noLead.has(i) ? 0 : rng.int(1, 7),
      isJustSoldTrap: traps.has(i),
      isMultiBrandTradeIn: multiBrand,
      destockingPriority: false,
    };
  });
}

/** Parc complet du tenant, déterministe pour un même seed et une même date. */
export function generateSyntheticStock(config: UpyourleadsTenantConfig, asOfMs: number): SyntheticVehicle[] {
  return config.concessions.flatMap((c) => generateConcessionStock(c, config.syntheticStock, asOfMs));
}

/* -------------------------------------------------------------------------- */
/* Statistiques (tableau « Performance des stocks »)                          */
/* -------------------------------------------------------------------------- */

export interface StockStatsRow {
  label: "Total VO" | "Total VN" | "Total VD" | "TOTAL";
  total: number;
  withoutLead: number;
  pctWithoutLead: number;
  withLead: number;
  pctWithLead: number;
}

const pct = (a: number, b: number) => (b === 0 ? 0 : Math.round((a / b) * 10000) / 100);

export function computeStockStatistics(vehicles: readonly SyntheticVehicle[]): StockStatsRow[] {
  const row = (label: StockStatsRow["label"], list: readonly SyntheticVehicle[]): StockStatsRow => {
    const withoutLead = list.filter((v) => v.associatedLeadsCount === 0).length;
    return {
      label,
      total: list.length,
      withoutLead,
      pctWithoutLead: pct(withoutLead, list.length),
      withLead: list.length - withoutLead,
      pctWithLead: pct(list.length - withoutLead, list.length),
    };
  };
  return [
    row("Total VO", vehicles.filter((v) => v.parc === "VO")),
    row("Total VN", vehicles.filter((v) => v.parc === "VN")),
    row("Total VD", vehicles.filter((v) => v.parc === "VD")),
    row("TOTAL", vehicles),
  ];
}

/**
 * Tentations du showroom et jauge de Sang-Froid (`composure`, 0-100).
 * Céder remonte le Sang-Froid mais verrouille Upyourleads quelques secondes
 * réelles et déclenche un Vortex Temporel (minutes simulées) qui fait avancer la rue.
 */
import { MINUTE_MS } from "./clock-and-schedule";
import type { Rng } from "./random";

export type Temptation = "CAFE" | "COLLEGUE_BAVARD" | "SMARTPHONE" | "PARC_VO" | "VIENNOISERIES";

export interface TemptationSpec {
  label: string;
  composureGain: number;
  /** Verrouillage d'Upyourleads, en ms réelles (3 à 4 s). */
  lockMs: number;
  /** Minutes simulées englouties par le Vortex Temporel (10 à 40). */
  vortexMinutes: number;
  /** Délai simulé avant de pouvoir y retourner. */
  cooldownMinutes: number;
}

export const TEMPTATIONS: Readonly<Record<Temptation, TemptationSpec>> = {
  CAFE: { label: "Café", composureGain: 15, lockMs: 3500, vortexMinutes: 15, cooldownMinutes: 60 },
  COLLEGUE_BAVARD: { label: "Collègue bavard", composureGain: 10, lockMs: 4000, vortexMinutes: 40, cooldownMinutes: 90 },
  SMARTPHONE: { label: "Smartphone", composureGain: 8, lockMs: 3000, vortexMinutes: 10, cooldownMinutes: 20 },
  PARC_VO: { label: "Tour du parc VO", composureGain: 12, lockMs: 4000, vortexMinutes: 30, cooldownMinutes: 120 },
  VIENNOISERIES: { label: "Viennoiseries", composureGain: 20, lockMs: 3000, vortexMinutes: 20, cooldownMinutes: 180 },
};

/** Bonus « Pause Maîtrisée » : céder alors qu'aucun lead n'est en péril. */
export const CONTROLLED_BREAK = { extraComposure: 10, score: 50 } as const;

export interface ComposureState {
  composure: number;
  lockedUntilRealMs: number | null;
  lastTakenAtSimMs: Partial<Record<Temptation, number>>;
  controlledBreaks: number;
  riskyBreaks: number;
  score: number;
}

const clamp = (v: number) => Math.min(100, Math.max(0, v));

export function createComposure(initial = 70): ComposureState {
  return { composure: clamp(initial), lockedUntilRealMs: null, lastTakenAtSimMs: {}, controlledBreaks: 0, riskyBreaks: 0, score: 0 };
}

export function applyComposureDelta(state: ComposureState, delta: number): ComposureState {
  return { ...state, composure: clamp(state.composure + delta) };
}

/** Érosion naturelle : la pression monte avec le nombre de leads en péril. */
export function decayComposure(state: ComposureState, simMinutes: number, leadsAtRisk: number): ComposureState {
  if (simMinutes <= 0) return state;
  return applyComposureDelta(state, -simMinutes * (0.1 + 0.05 * leadsAtRisk));
}

export type ComposureLevel = "SEREIN" | "TENDU" | "AU_BORD";

export function composureLevel(composure: number): ComposureLevel {
  return composure >= 60 ? "SEREIN" : composure >= 30 ? "TENDU" : "AU_BORD";
}

export function isLmsLocked(state: ComposureState, nowRealMs: number): boolean {
  return state.lockedUntilRealMs !== null && nowRealMs < state.lockedUntilRealMs;
}

export type TemptationRefusal = "LOCKED" | "COOLDOWN";

export function canTakeTemptation(state: ComposureState, id: Temptation, now: { simMs: number; realMs: number }): TemptationRefusal | null {
  if (isLmsLocked(state, now.realMs)) return "LOCKED";
  const last = state.lastTakenAtSimMs[id];
  if (last !== undefined && now.simMs - last < TEMPTATIONS[id].cooldownMinutes * MINUTE_MS) return "COOLDOWN";
  return null;
}

export interface TemptationResult {
  state: ComposureState;
  /** Minutes simulées à passer à `advanceClock` (la rue accélère). */
  vortexMinutes: number;
  lockedUntilRealMs: number;
  controlledBreak: boolean;
  composureDelta: number;
}

export function takeTemptation(state: ComposureState, id: Temptation, ctx: { simMs: number; realMs: number; leadsAtRisk: number }): TemptationResult {
  const refusal = canTakeTemptation(state, id, ctx);
  if (refusal) throw new Error(`Tentation indisponible (${refusal})`);
  const spec = TEMPTATIONS[id];
  const controlledBreak = ctx.leadsAtRisk === 0;
  const composureDelta = spec.composureGain + (controlledBreak ? CONTROLLED_BREAK.extraComposure : 0);
  const lockedUntilRealMs = ctx.realMs + spec.lockMs;
  const next: ComposureState = {
    ...applyComposureDelta(state, composureDelta),
    lockedUntilRealMs,
    lastTakenAtSimMs: { ...state.lastTakenAtSimMs, [id]: ctx.simMs },
    controlledBreaks: state.controlledBreaks + (controlledBreak ? 1 : 0),
    riskyBreaks: state.riskyBreaks + (controlledBreak ? 0 : 1),
    score: state.score + (controlledBreak ? CONTROLLED_BREAK.score : 0),
  };
  return { state: next, vortexMinutes: spec.vortexMinutes, lockedUntilRealMs, controlledBreak, composureDelta };
}

/** Prochain pop-up Viennoiseries : entre 45 et 90 minutes simulées. */
export function nextPastryPopupAt(rng: Rng, fromSimMs: number): number {
  return fromSimMs + rng.int(45, 90) * MINUTE_MS;
}

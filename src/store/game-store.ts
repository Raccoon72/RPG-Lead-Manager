import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import type { ScenarioPreset } from "../schemas/scenario-preset";
import type { LeadState } from "../schemas/lead-state";
import {
  createComposure,
  takeTemptation as engineTakeTemptation,
  decayComposure,
  type ComposureState,
  type Temptation,
} from "../engine/showroom-distractions";
import { generateSyntheticStock, type SyntheticVehicle } from "../engine/synthetic-stock-generator";
import { PLAQUE_PACA_DETOX, ONBOARDING_JUNIOR } from "../presets";

/* -------------------------------------------------------------------------- */
/* Registre des presets                                                       */
/* -------------------------------------------------------------------------- */

export const PRESET_REGISTRY: Record<string, ScenarioPreset> = {
  "plaque-paca-detox": PLAQUE_PACA_DETOX,
  "onboarding-junior": ONBOARDING_JUNIOR,
};

export function getPreset(slug: string): ScenarioPreset | null {
  return PRESET_REGISTRY[slug] ?? null;
}

/* -------------------------------------------------------------------------- */
/* Types                                                                      */
/* -------------------------------------------------------------------------- */

export type UYLView =
  | "DASHBOARD"
  | "MY_TASKS"
  | "LEADS"
  | "PLANNING"
  | "OPPORTUNITIES"
  | "EXCHANGES"
  | "LEAD_DETAIL"
  | "REPORTING"
  | "STOCK"
  | "ADMIN_CONCESSION";

export interface PlayerSession {
  slug: string;
  concessionId: string;
  memberId: string;
}

export interface GameState {
  simMs: number;
  timeScale: number;
  paused: boolean;
  leads: LeadState[];
  vehicles: SyntheticVehicle[];
  composure: ComposureState;
  selectedLeadId: number | null;
  activeView: UYLView;
  callWidgetLeadId: number | null;
  lockedUntilRealMs: number | null;
  stageIndex: number;
  score: number;
  commissionEur: number;
  nextPastryAt: number | null;
  showPastryPopup: boolean;
  managerMode: boolean;
}

interface GameStore {
  session: PlayerSession | null;
  gameState: GameState | null;

  initGame: (slug: string, concessionId: string, memberId: string) => void;
  resetGame: () => void;
  setView: (view: UYLView) => void;
  selectLead: (leadId: number | null) => void;
  emergencyPauseAndSave: () => void;
  togglePause: () => void;
  setTimeScale: (scale: number) => void;
  tick: (elapsedRealMs: number, nowRealMs: number) => void;
  applyTemptation: (id: Temptation) => void;
  openCallWidget: (leadId: number) => void;
  closeCallWidget: () => void;
  dismissPastryPopup: () => void;
  updateLead: (leadId: number, updater: (lead: LeadState) => LeadState) => void;
  setManagerMode: (mode: boolean) => void;
  markDestocking: (vehicleId: string) => void;
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function buildInitialGameState(preset: ScenarioPreset): GameState {
  const stage = preset.progression[0]!;
  const startMs = Date.parse(preset.simulationStartAt);
  return {
    simMs: startMs,
    timeScale: stage.timeScale,
    paused: true,
    leads: preset.initialLeads,
    vehicles: generateSyntheticStock(preset.config, startMs),
    composure: createComposure(70),
    selectedLeadId: null,
    activeView: "DASHBOARD",
    callWidgetLeadId: null,
    lockedUntilRealMs: null,
    stageIndex: 0,
    score: 0,
    commissionEur: 0,
    nextPastryAt: null,
    showPastryPopup: false,
    managerMode: false,
  };
}

function leadsAtRisk(leads: LeadState[]): number {
  return leads.filter(
    (l) =>
      l.isAccessibleInLms &&
      l.pedestrian.lane === "RED" &&
      !l.suffering.active,
  ).length;
}

/* -------------------------------------------------------------------------- */
/* Store                                                                      */
/* -------------------------------------------------------------------------- */

export const useGameStore = create<GameStore>()(
  persist(
    (set, get) => ({
      session: null,
      gameState: null,

      initGame(slug, concessionId, memberId) {
        const preset = getPreset(slug);
        if (!preset) return;
        const existing = get();
        if (existing.session?.slug === slug && existing.session?.memberId === memberId && existing.gameState) {
          set({ session: { slug, concessionId, memberId } });
          return;
        }
        set({
          session: { slug, concessionId, memberId },
          gameState: buildInitialGameState(preset),
        });
      },

      resetGame() {
        const { session } = get();
        if (!session) return;
        const preset = getPreset(session.slug);
        if (!preset) return;
        set({ gameState: buildInitialGameState(preset) });
      },

      setView(view) {
        set((s) => ({
          gameState: s.gameState
            ? { ...s.gameState, activeView: view, selectedLeadId: view === "LEAD_DETAIL" ? s.gameState.selectedLeadId : null }
            : null,
        }));
      },

      selectLead(leadId) {
        set((s) => ({
          gameState: s.gameState
            ? { ...s.gameState, selectedLeadId: leadId, activeView: leadId !== null ? "LEAD_DETAIL" : s.gameState.activeView }
            : null,
        }));
      },

      emergencyPauseAndSave() {
        set((s) => ({
          gameState: s.gameState ? { ...s.gameState, paused: true } : null,
        }));
        // Zustand persist flushes synchronously on set
      },

      togglePause() {
        set((s) => ({
          gameState: s.gameState ? { ...s.gameState, paused: !s.gameState.paused } : null,
        }));
      },

      setTimeScale(scale) {
        set((s) => ({
          gameState: s.gameState ? { ...s.gameState, timeScale: scale } : null,
        }));
      },

      tick(elapsedRealMs, nowRealMs) {
        const { gameState } = get();
        if (!gameState || gameState.paused) return;

        const isLocked = gameState.lockedUntilRealMs !== null && nowRealMs < gameState.lockedUntilRealMs;

        const simElapsed = elapsedRealMs * gameState.timeScale * 1000 / 60;
        const newSimMs = gameState.simMs + simElapsed;

        const atRisk = leadsAtRisk(gameState.leads);
        const newComposure = decayComposure(gameState.composure, simElapsed / 60000, atRisk);

        // Pastry popup scheduling
        let { nextPastryAt, showPastryPopup } = gameState;
        if (nextPastryAt === null) {
          nextPastryAt = newSimMs + 45 * 60 * 1000 + Math.random() * 45 * 60 * 1000;
        }
        if (!showPastryPopup && newSimMs >= nextPastryAt) {
          showPastryPopup = true;
        }

        set((s) => ({
          gameState: s.gameState
            ? {
                ...s.gameState,
                simMs: newSimMs,
                composure: newComposure,
                lockedUntilRealMs: isLocked ? s.gameState.lockedUntilRealMs : null,
                nextPastryAt,
                showPastryPopup,
              }
            : null,
        }));
      },

      applyTemptation(id) {
        const { gameState } = get();
        if (!gameState) return;
        try {
          const result = engineTakeTemptation(gameState.composure, id, {
            simMs: gameState.simMs,
            realMs: Date.now(),
            leadsAtRisk: leadsAtRisk(gameState.leads),
          });
          set((s) => ({
            gameState: s.gameState
              ? {
                  ...s.gameState,
                  composure: result.state,
                  lockedUntilRealMs: result.lockedUntilRealMs,
                  score: s.gameState.score + (result.controlledBreak ? 50 : 0),
                }
              : null,
          }));
        } catch {
          // tentation indisponible (cooldown/locked)
        }
      },

      openCallWidget(leadId) {
        set((s) => ({
          gameState: s.gameState ? { ...s.gameState, callWidgetLeadId: leadId } : null,
        }));
      },

      closeCallWidget() {
        set((s) => ({
          gameState: s.gameState ? { ...s.gameState, callWidgetLeadId: null } : null,
        }));
      },

      dismissPastryPopup() {
        set((s) => ({
          gameState: s.gameState
            ? {
                ...s.gameState,
                showPastryPopup: false,
                nextPastryAt: s.gameState.simMs + 45 * 60 * 1000 + Math.random() * 45 * 60 * 1000,
              }
            : null,
        }));
      },

      updateLead(leadId, updater) {
        set((s) => ({
          gameState: s.gameState
            ? {
                ...s.gameState,
                leads: s.gameState.leads.map((l) => (l.id === leadId ? updater(l) : l)),
              }
            : null,
        }));
      },

      setManagerMode(mode) {
        set((s) => ({
          gameState: s.gameState
            ? { ...s.gameState, managerMode: mode, activeView: mode ? "REPORTING" : "DASHBOARD" }
            : null,
        }));
      },

      markDestocking(vehicleId) {
        set((s) => ({
          gameState: s.gameState
            ? {
                ...s.gameState,
                vehicles: s.gameState.vehicles.map((v) =>
                  v.id === vehicleId ? { ...v, destockingPriority: !v.destockingPriority } : v,
                ),
              }
            : null,
        }));
      },
    }),
    {
      name: "uyl-rpg-game",
      storage: createJSONStorage(() => {
        if (typeof window === "undefined") return { getItem: () => null, setItem: () => {}, removeItem: () => {} };
        return localStorage;
      }),
      partialize: (s) => ({ session: s.session, gameState: s.gameState }),
    },
  ),
);

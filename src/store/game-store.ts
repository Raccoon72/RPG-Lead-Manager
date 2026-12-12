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

export interface FeedbackToast {
  id: string;
  type: "COMMISSION" | "EVAPORATION" | "INFO";
  label: string;
  amountEur?: number;
  scorePoints?: number;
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
  toasts: FeedbackToast[];
  notifiedEvaporations: number[];
  missionBriefingDismissed: boolean;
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
  addToast: (toast: Omit<FeedbackToast, "id">) => void;
  dismissToast: (id: string) => void;
  scheduleCallback: (leadId: number, simMs: number) => void;
  scheduleAppointment: (leadId: number, simMs: number) => void;
  dismissMissionBriefing: () => void;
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
    toasts: [],
    notifiedEvaporations: [],
    missionBriefingDismissed: false,
  };
}

let toastSeq = 0;
function makeToastId(): string { return `t${++toastSeq}`; }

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
        const { gameState, session } = get();
        if (!gameState || gameState.paused) return;
        const preset = session ? getPreset(session.slug) : null;
        const marginPerEvap = preset
          ? Math.round(preset.config.roi.appointmentToSaleRate * preset.config.roi.averageMarginPerSaleEur)
          : 300;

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

        // Détection des nouvelles évaporations (leads qui passent le deadline ce tick)
        const newlyEvaporated = gameState.leads.filter((l) => {
          if (!l.evaporationDeadlineAt) return false;
          if (gameState.notifiedEvaporations.includes(l.id)) return false;
          const dl = Date.parse(l.evaporationDeadlineAt);
          return gameState.simMs < dl && newSimMs >= dl;
        });
        const newNotified = [...gameState.notifiedEvaporations, ...newlyEvaporated.map((l) => l.id)];
        const evapToasts: FeedbackToast[] = newlyEvaporated.map((l) => ({
          id: makeToastId(),
          type: "EVAPORATION" as const,
          label: `${l.client.firstName || `#${l.id}`} est parti chez la concurrence`,
          amountEur: marginPerEvap,
        }));

        set((s) => ({
          gameState: s.gameState
            ? {
                ...s.gameState,
                simMs: newSimMs,
                composure: newComposure,
                lockedUntilRealMs: isLocked ? s.gameState.lockedUntilRealMs : null,
                nextPastryAt,
                showPastryPopup,
                notifiedEvaporations: newNotified,
                toasts: evapToasts.length > 0
                  ? [...s.gameState.toasts.slice(-3), ...evapToasts]
                  : s.gameState.toasts,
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

      addToast(toast) {
        const id = makeToastId();
        set((s) => ({
          gameState: s.gameState
            ? { ...s.gameState, toasts: [...s.gameState.toasts.slice(-4), { ...toast, id }] }
            : null,
        }));
      },

      dismissToast(id) {
        set((s) => ({
          gameState: s.gameState
            ? { ...s.gameState, toasts: s.gameState.toasts.filter((t) => t.id !== id) }
            : null,
        }));
      },

      scheduleCallback(leadId, simMs) {
        const dueAt = new Date(simMs + 30 * 60 * 1000).toISOString();
        set((s) => {
          if (!s.gameState) return {};
          const memberId = s.session?.memberId ?? "player";
          const leads: LeadState[] = s.gameState.leads.map((l) => {
            if (l.id !== leadId) return l;
            const cb = { id: `cb-${leadId}-${Date.now()}`, dueAt, comment: "Rappel planifié", createdBy: memberId, status: "PLANIFIE" as const };
            const entry = { id: `je-cb-${Date.now()}`, at: new Date(simMs).toISOString(), statusAtTime: l.status, actor: { kind: "USER" as const, memberId }, kind: "CALLBACK_SCHEDULED" as const, title: "RAPPEL PLANIFIÉ", comment: null, suffering: l.suffering.active };
            return { ...l, status: "A_RAPPELER_PAR_LE_VENDEUR" as const, callbacks: [...l.callbacks, cb], journal: [...l.journal, entry], firstHandledAt: l.firstHandledAt ?? new Date(simMs).toISOString() } as LeadState;
          });
          const toast: FeedbackToast = { id: makeToastId(), type: "COMMISSION", label: "Rappel planifié ✓", scorePoints: 20 };
          return { gameState: { ...s.gameState, leads, score: s.gameState.score + 20, toasts: [...s.gameState.toasts.slice(-4), toast] } };
        });
      },

      dismissMissionBriefing() {
        set((s) => ({
          gameState: s.gameState
            ? { ...s.gameState, missionBriefingDismissed: true }
            : null,
        }));
      },

      scheduleAppointment(leadId, simMs) {
        const at = new Date(simMs + 2 * 60 * 60 * 1000).toISOString();
        set((s) => {
          if (!s.gameState) return {};
          const memberId = s.session?.memberId ?? "player";
          const leads: LeadState[] = s.gameState.leads.map((l) => {
            if (l.id !== leadId) return l;
            const apt = { id: `apt-${leadId}-${Date.now()}`, at, type: "SUR_PLACE" as const, durationMinutes: 60, comment: "RDV planifié", createdBy: memberId, confirmed: false, status: "PLANIFIE" as const };
            const entry = { id: `je-apt-${Date.now()}`, at: new Date(simMs).toISOString(), statusAtTime: l.status, actor: { kind: "USER" as const, memberId }, kind: "APPOINTMENT_SCHEDULED" as const, title: "RENDEZ-VOUS PLANIFIÉ", comment: null, suffering: l.suffering.active };
            return { ...l, status: "EN_ATTENTE_DE_RENDEZ_VOUS" as const, appointments: [...l.appointments, apt], journal: [...l.journal, entry], firstHandledAt: l.firstHandledAt ?? new Date(simMs).toISOString() } as LeadState;
          });
          const commissionEur = s.gameState.commissionEur + 50;
          const toast: FeedbackToast = { id: makeToastId(), type: "COMMISSION", label: "RDV planifié ✓", amountEur: 50, scorePoints: 100 };
          return { gameState: { ...s.gameState, leads, score: s.gameState.score + 100, commissionEur, toasts: [...s.gameState.toasts.slice(-4), toast] } };
        });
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

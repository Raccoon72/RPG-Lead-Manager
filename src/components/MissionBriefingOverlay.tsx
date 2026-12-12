"use client";

import { useGameStore, getPreset } from "@/store/game-store";

export default function MissionBriefingOverlay() {
  const session = useGameStore((s) => s.session);
  const gameState = useGameStore((s) => s.gameState);
  const togglePause = useGameStore((s) => s.togglePause);
  const dismissMissionBriefing = useGameStore((s) => s.dismissMissionBriefing);

  const preset = session ? getPreset(session.slug) : null;

  if (!gameState || !preset) return null;
  if (!gameState.paused || gameState.missionBriefingDismissed) return null;

  const stage = preset.progression[gameState.stageIndex];
  if (!stage) return null;

  const FEATURE_LABELS: Record<string, string> = {
    STREET: "Rue des infomédiaires",
    LEAD_SHEET: "Fiche lead complète",
    COMMENT: "Commentaires",
    CALLBACK: "Planifier un rappel",
    APPOINTMENT: "Planifier un rendez-vous",
    ACTIVE_LISTENING_CALLS: "Widget d'appel (écoute active)",
    STOCK_BROWSER: "Parcourir le stock",
    LEAD_ACTIONS: "Actions sur le lead",
    TEMPTATIONS: "Tentations du showroom",
    SVI: "SVI — coordonnées masquées",
    ORDER_GIVER_JOURNEYS: "Parcours donneurs d'ordres",
    PLANNING_COLLISIONS: "Détection de collisions agenda",
  };

  function handleStart() {
    dismissMissionBriefing();
    if (gameState?.paused) togglePause();
  }

  return (
    <div
      className="absolute inset-0 z-50 flex items-center justify-center"
      style={{ background: "rgba(19,34,56,0.85)", backdropFilter: "blur(4px)" }}
    >
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden"
        style={{ border: "1px solid #E5E7EB" }}
      >
        {/* Header */}
        <div className="px-6 py-5" style={{ background: "#132238" }}>
          <div className="flex items-center gap-2 mb-1">
            <span
              className="text-[10px] font-semibold px-2 py-0.5 rounded-full text-white"
              style={{ background: "#1496B7" }}
            >
              Palier {gameState.stageIndex + 1} / {preset.progression.length}
            </span>
          </div>
          <h2 className="text-lg font-bold text-white">{stage.label}</h2>
        </div>

        {/* Body */}
        <div className="px-6 py-5">
          <div className="mb-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">Objectif</div>
            <p className="text-sm text-gray-700 leading-relaxed">{stage.objective}</p>
          </div>

          <div className="mb-5">
            <div className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">Fonctionnalités disponibles</div>
            <div className="flex flex-wrap gap-1.5">
              {stage.features.map((f) => (
                <span
                  key={f}
                  className="text-[10px] font-medium px-2 py-1 rounded-full"
                  style={{ background: "#F0F4FF", color: "#1496B7", border: "1px solid #C7D7FE" }}
                >
                  {FEATURE_LABELS[f] ?? f}
                </span>
              ))}
            </div>
          </div>

          <div className="rounded-lg px-4 py-3 text-xs mb-5" style={{ background: "#F9FAFB" }}>
            <span className="font-semibold" style={{ color: "#132238" }}>Vitesse de simulation : </span>
            <span className="text-gray-600">{stage.timeScale}× — {stage.leadsPerSimulatedHour} lead(s)/h simulée</span>
          </div>

          <button
            onClick={handleStart}
            className="w-full py-3 rounded-xl text-white font-semibold text-sm transition-opacity hover:opacity-90"
            style={{ background: "#E94E77" }}
          >
            Commencer la mission →
          </button>
        </div>
      </div>
    </div>
  );
}

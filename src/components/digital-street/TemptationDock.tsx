"use client";

import { useState } from "react";
import { useGameStore } from "@/store/game-store";
import { TEMPTATIONS, canTakeTemptation, isLmsLocked } from "@/engine/showroom-distractions";
import type { Temptation } from "@/engine/showroom-distractions";

const ICONS: Record<Temptation, string> = {
  CAFE: "☕",
  COLLEGUE_BAVARD: "💬",
  SMARTPHONE: "📱",
  PARC_VO: "🚗",
  VIENNOISERIES: "🥐",
};

export default function TemptationDock() {
  const gameState = useGameStore((s) => s.gameState);
  const applyTemptation = useGameStore((s) => s.applyTemptation);
  const dismissPastryPopup = useGameStore((s) => s.dismissPastryPopup);
  const [tooltip, setTooltip] = useState<Temptation | null>(null);

  if (!gameState) return null;

  const nowReal = Date.now();
  const isLocked = isLmsLocked(gameState.composure, nowReal);

  return (
    <>
      {/* Pastry popup */}
      {gameState.showPastryPopup && (
        <div
          className="absolute top-4 right-4 z-50 rounded-xl shadow-lg border border-amber-200 p-3 flex items-center gap-3 text-sm"
          style={{ background: "#FFFBEB" }}
        >
          <span className="text-2xl">🥐</span>
          <div>
            <div className="font-semibold text-amber-800">Viennoiseries dans la salle !</div>
            <div className="text-xs text-amber-600">Prendre une pause (risque le vortex) ?</div>
          </div>
          <div className="flex flex-col gap-1">
            <button
              onClick={() => { applyTemptation("VIENNOISERIES"); dismissPastryPopup(); }}
              className="text-xs px-2 py-1 rounded font-semibold text-white"
              style={{ background: "#F59E0B" }}
            >
              Oui
            </button>
            <button
              onClick={dismissPastryPopup}
              className="text-xs px-2 py-1 rounded font-semibold text-gray-600 bg-gray-100"
            >
              Non
            </button>
          </div>
        </div>
      )}

      {/* Vortex overlay */}
      {isLocked && (
        <div className="absolute inset-0 z-40 pointer-events-none flex items-center justify-center"
          style={{ background: "rgba(99,20,180,0.15)" }}>
          <div className="text-6xl animate-spin" style={{ animationDuration: "2s" }}>🌀</div>
          <div className="absolute text-purple-200 text-sm font-bold mt-20">Vortex Temporel</div>
        </div>
      )}

      {/* Dock */}
      <div
        className="flex items-center gap-2 px-4 py-2 border-t flex-shrink-0"
        style={{ background: "#0F1B2D", borderColor: "rgba(255,255,255,0.08)" }}
      >
        <span className="text-[9px] text-white/30 uppercase tracking-widest mr-2">Tentations</span>
        {(Object.entries(TEMPTATIONS) as [Temptation, typeof TEMPTATIONS[Temptation]][]).map(([id, spec]) => {
          const refusal = canTakeTemptation(gameState.composure, id, {
            simMs: gameState.simMs,
            realMs: nowReal,
          });
          const disabled = refusal !== null || isLocked;
          return (
            <div key={id} className="relative">
              <button
                onClick={() => applyTemptation(id)}
                onMouseEnter={() => setTooltip(id)}
                onMouseLeave={() => setTooltip(null)}
                disabled={disabled}
                className="w-9 h-9 rounded-lg flex flex-col items-center justify-center transition-all"
                style={{
                  background: disabled ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.12)",
                  opacity: disabled ? 0.4 : 1,
                  cursor: disabled ? "not-allowed" : "pointer",
                }}
              >
                <span className="text-lg leading-none">{ICONS[id]}</span>
                <span className="text-[7px] text-white/50 mt-0.5">+{spec.composureGain}</span>
              </button>
              {tooltip === id && (
                <div
                  className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-50 rounded-lg shadow-lg p-2 text-xs w-40"
                  style={{ background: "#1e3a5f", color: "white" }}
                >
                  <div className="font-bold mb-1">{spec.label}</div>
                  <div className="text-white/70">+{spec.composureGain} sang-froid</div>
                  <div className="text-red-300">+{spec.vortexMinutes} min simulées</div>
                  {refusal === "COOLDOWN" && <div className="text-yellow-300 mt-1">Cooldown en cours</div>}
                  {refusal === "LOCKED" && <div className="text-red-300 mt-1">Vortex actif</div>}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}

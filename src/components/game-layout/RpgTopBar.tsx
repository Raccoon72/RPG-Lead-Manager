"use client";

import { useGameStore, getPreset } from "@/store/game-store";
import { composureLevel } from "@/engine/showroom-distractions";

const CLOCK_SPEED_LABELS: Record<number, string> = { 1: "×1", 2: "×2", 3: "×3" };

function formatSimTime(ms: number): string {
  const d = new Date(ms);
  const h = d.getHours().toString().padStart(2, "0");
  const m = d.getMinutes().toString().padStart(2, "0");
  const days = ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];
  return `${days[d.getDay()]} ${h}:${m}`;
}

export default function RpgTopBar() {
  const session = useGameStore((s) => s.session);
  const gameState = useGameStore((s) => s.gameState);
  const togglePause = useGameStore((s) => s.togglePause);
  const setTimeScale = useGameStore((s) => s.setTimeScale);
  const emergencyPauseAndSave = useGameStore((s) => s.emergencyPauseAndSave);

  if (!session || !gameState) return null;

  const preset = getPreset(session.slug);
  const concession = preset?.config.concessions.find((c) => c.id === session.concessionId);
  const level = composureLevel(gameState.composure.composure);
  const composureColor = level === "SEREIN" ? "#58C496" : level === "TENDU" ? "#F59E0B" : "#E94E77";

  const myTasks = gameState.leads.filter(
    (l) => l.assignedMemberId === session.memberId && l.isAccessibleInLms && l.pedestrian.lane !== "EVAPORATED",
  ).length;

  return (
    <div
      className="flex items-center justify-between px-4 py-2 border-b flex-shrink-0"
      style={{ background: "#132238", borderColor: "#1e3a5f", height: "48px" }}
    >
      {/* Gauche : concession + horloge */}
      <div className="flex items-center gap-4">
        <span className="text-white font-semibold text-sm">{concession?.label ?? session.slug}</span>
        <div className="flex items-center gap-1 bg-white/10 rounded-md px-2 py-1">
          <button
            onClick={togglePause}
            className="text-white text-xs font-mono px-1 hover:text-yellow-300"
          >
            {gameState.paused ? "▶" : "⏸"}
          </button>
          <span className="text-white/80 text-xs font-mono">{formatSimTime(gameState.simMs)}</span>
          {[1, 2, 3].map((s) => (
            <button
              key={s}
              onClick={() => setTimeScale(s)}
              className="text-xs px-1 rounded transition-colors"
              style={{
                color: gameState.timeScale === s ? "#1496B7" : "rgba(255,255,255,0.6)",
                fontWeight: gameState.timeScale === s ? "700" : "400",
              }}
            >
              {CLOCK_SPEED_LABELS[s]}
            </button>
          ))}
        </div>
      </div>

      {/* Centre : commission + sang-froid */}
      <div className="flex items-center gap-4">
        <div className="text-center">
          <div className="text-xs text-white/50">Commission</div>
          <div className="text-sm font-bold" style={{ color: "#58C496" }}>
            {gameState.commissionEur.toLocaleString("fr-FR")} €
          </div>
        </div>
        <div className="flex flex-col items-center gap-0.5 w-28">
          <div className="flex justify-between w-full">
            <span className="text-xs text-white/50">Sang-Froid</span>
            <span className="text-xs font-mono" style={{ color: composureColor }}>
              {Math.round(gameState.composure.composure)}%
            </span>
          </div>
          <div className="w-full h-1.5 bg-white/20 rounded-full overflow-hidden">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{ width: `${gameState.composure.composure}%`, background: composureColor }}
            />
          </div>
        </div>
      </div>

      {/* Droite : tâches + urgence */}
      <div className="flex items-center gap-3">
        {myTasks > 0 && (
          <div className="flex items-center gap-1">
            <span className="text-white/60 text-xs">Tâches</span>
            <span
              className="text-white text-xs font-bold w-5 h-5 rounded-full flex items-center justify-center"
              style={{ background: "#E94E77" }}
            >
              {myTasks}
            </span>
          </div>
        )}
        <button
          onClick={emergencyPauseAndSave}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-xs font-bold transition-colors hover:opacity-90"
          style={{ background: "#E94E77" }}
        >
          🚨 Client dans le hall !
        </button>
      </div>
    </div>
  );
}

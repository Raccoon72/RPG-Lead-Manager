"use client";

import { Search, Bell } from "lucide-react";
import { useGameStore, getPreset } from "@/store/game-store";

export default function CRMTopBar() {
  const session = useGameStore((s) => s.session);
  const gameState = useGameStore((s) => s.gameState);
  const emergencyPauseAndSave = useGameStore((s) => s.emergencyPauseAndSave);

  if (!session || !gameState) return null;

  const preset = getPreset(session.slug);
  const member = preset?.config.team.find((m) => m.id === session.memberId);

  const initials = (name: string) =>
    name.split(" ").map((w) => w[0] ?? "").slice(0, 2).join("").toUpperCase();

  return (
    <div
      className="flex items-center justify-between px-4 py-2 border-b flex-shrink-0"
      style={{ background: "#FFFFFF", borderColor: "#E5E7EB", height: "48px" }}
    >
      {/* Recherche */}
      <div
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg flex-1 max-w-sm"
        style={{ background: "#F4F5F7" }}
      >
        <Search size={14} className="text-gray-400" />
        <span className="text-sm text-gray-400">Rechercher un lead…</span>
      </div>

      {/* Droite */}
      <div className="flex items-center gap-3 ml-4">
        <button
          onClick={emergencyPauseAndSave}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-xs font-bold hover:opacity-90 transition-opacity"
          style={{ background: "#E94E77" }}
        >
          🚨 Client dans le hall !
        </button>

        <button className="relative p-1.5 rounded-lg hover:bg-gray-100 transition-colors">
          <Bell size={16} className="text-gray-500" />
        </button>

        {member && (
          <div
            className="w-7 h-7 rounded-full flex items-center justify-center text-white text-[11px] font-bold"
            style={{ background: "#132238" }}
          >
            {initials(member.displayName)}
          </div>
        )}
      </div>
    </div>
  );
}

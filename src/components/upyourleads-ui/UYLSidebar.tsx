"use client";

import { useGameStore, type UYLView } from "@/store/game-store";
import {
  LayoutDashboard, CheckSquare, Calendar, Users, TrendingUp,
  MessageSquare, PlusCircle,
} from "lucide-react";

const NAV_ITEMS: { view: UYLView; label: string; icon: React.ComponentType<{ size?: number; className?: string }> }[] = [
  { view: "DASHBOARD", label: "Tableau de bord", icon: LayoutDashboard },
  { view: "MY_TASKS", label: "Mes tâches", icon: CheckSquare },
  { view: "PLANNING", label: "Planning", icon: Calendar },
  { view: "LEADS", label: "Gestion des leads", icon: Users },
  { view: "OPPORTUNITIES", label: "Opportunités", icon: TrendingUp },
  { view: "EXCHANGES", label: "Mes échanges", icon: MessageSquare },
];

export default function UYLSidebar() {
  const activeView = useGameStore((s) => s.gameState?.activeView ?? "DASHBOARD");
  const setView = useGameStore((s) => s.setView);
  const session = useGameStore((s) => s.session);
  const leads = useGameStore((s) => s.gameState?.leads ?? []);

  const myTasksCount = leads.filter(
    (l) => l.assignedMemberId === session?.memberId &&
      l.isAccessibleInLms &&
      l.pedestrian.lane !== "EVAPORATED",
  ).length;

  return (
    <div
      className="flex flex-col flex-shrink-0 h-full overflow-y-auto"
      style={{ width: "200px", background: "#132238" }}
    >
      {/* Logo */}
      <div className="px-4 py-3 border-b border-white/10 flex-shrink-0">
        <span className="text-white font-bold text-base tracking-tight">upyourleads</span>
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-2">
        {NAV_ITEMS.map(({ view, label, icon: Icon }) => {
          const isActive = activeView === view || (view === "LEADS" && activeView === "LEAD_DETAIL");
          return (
            <button
              key={view}
              onClick={() => setView(view)}
              className="w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors"
              style={{
                background: isActive ? "rgba(255,255,255,0.12)" : "transparent",
                color: isActive ? "white" : "rgba(255,255,255,0.6)",
                borderLeft: isActive ? "3px solid #E94E77" : "3px solid transparent",
              }}
            >
              <Icon size={15} />
              <span className="text-sm">{label}</span>
              {view === "MY_TASKS" && myTasksCount > 0 && (
                <span
                  className="ml-auto text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0"
                  style={{ background: "#E94E77" }}
                >
                  {myTasksCount > 9 ? "9+" : myTasksCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Saisie Manuelle */}
      <div className="px-3 pb-3 flex-shrink-0">
        <button
          className="w-full flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-medium transition-colors"
          style={{ background: "rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.7)" }}
          onClick={() => alert("Saisie manuelle : disponible en Jalon 4")}
        >
          <PlusCircle size={14} />
          Saisie Manuelle
        </button>
      </div>
    </div>
  );
}

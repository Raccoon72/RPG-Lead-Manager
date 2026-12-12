"use client";

import { useMemo } from "react";
import { useGameStore, getPreset, type UYLView } from "@/store/game-store";
import {
  LayoutDashboard, CheckSquare, Calendar, Users, TrendingUp,
  MessageSquare, PlusCircle, BarChart2, Package, Building2,
} from "lucide-react";

type NavItem = { view: UYLView; label: string; icon: React.ComponentType<{ size?: number }> };

const SELLER_NAV: NavItem[] = [
  { view: "DASHBOARD",     label: "Tableau de bord",  icon: LayoutDashboard },
  { view: "MY_TASKS",      label: "Mes tâches",        icon: CheckSquare },
  { view: "PLANNING",      label: "Planning",          icon: Calendar },
  { view: "LEADS",         label: "Gestion des leads", icon: Users },
  { view: "OPPORTUNITIES", label: "Opportunités",      icon: TrendingUp },
  { view: "EXCHANGES",     label: "Mes échanges",      icon: MessageSquare },
];

const MANAGER_NAV: NavItem[] = [
  { view: "REPORTING",        label: "Reporting",        icon: BarChart2 },
  { view: "STOCK",            label: "Performance stocks", icon: Package },
  { view: "ADMIN_CONCESSION", label: "Concessions",      icon: Building2 },
];

export default function CRMSidebar() {
  const session = useGameStore((s) => s.session);
  const gameState = useGameStore((s) => s.gameState);
  const setView = useGameStore((s) => s.setView);
  const preset = useMemo(() => (session ? getPreset(session.slug) : null), [session]);

  const activeView = gameState?.activeView ?? "DASHBOARD";
  const managerMode = gameState?.managerMode ?? false;

  const leads = gameState?.leads ?? [];
  const myTasksCount = leads.filter(
    (l) =>
      l.assignedMemberId === session?.memberId &&
      l.isAccessibleInLms &&
      l.pedestrian.lane !== "EVAPORATED",
  ).length;

  const member = preset?.config.team.find((m) => m.id === session?.memberId);
  const isManager = member?.role === "CHEF_DES_VENTES" || member?.role === "DIRECTEUR";
  const concession = preset?.config.concessions.find((c) => c.id === session?.concessionId);

  const navItems = managerMode && isManager ? MANAGER_NAV : SELLER_NAV;

  return (
    <div
      className="flex flex-col flex-shrink-0 h-full overflow-y-auto"
      style={{ width: "200px", background: "#132238" }}
    >
      {/* En-tête : nom de la concession (marque blanche) */}
      <div className="px-4 py-3 border-b border-white/10 flex-shrink-0">
        <div className="text-white font-bold text-sm leading-tight truncate">
          {concession?.label ?? "Concession"}
        </div>
        <div className="text-[9px] mt-0.5" style={{ color: "rgba(255,255,255,0.4)" }}>
          {managerMode ? "MODE ENCADRANT" : "Gestion des leads"}
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-2">
        {navItems.map(({ view, label, icon: Icon }) => {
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

      {/* Saisie Manuelle (mode vendeur uniquement) */}
      {!managerMode && (
        <div className="px-3 pb-3 flex-shrink-0">
          <button
            className="w-full flex items-center justify-center gap-2 py-2 rounded-lg text-sm font-medium"
            style={{ background: "rgba(255,255,255,0.08)", color: "rgba(255,255,255,0.7)" }}
          >
            <PlusCircle size={14} />
            Saisie Manuelle
          </button>
        </div>
      )}
    </div>
  );
}

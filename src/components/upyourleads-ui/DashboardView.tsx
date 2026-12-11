"use client";

import { useMemo } from "react";
import { useGameStore, getPreset } from "@/store/game-store";

export default function DashboardView() {
  const session = useGameStore((s) => s.session);
  const gameState = useGameStore((s) => s.gameState);
  const setView = useGameStore((s) => s.setView);

  const preset = useMemo(() => (session ? getPreset(session.slug) : null), [session]);

  if (!gameState || !session || !preset) return null;

  const leads = gameState.leads;
  const myLeads = leads.filter((l) => l.assignedMemberId === session.memberId && l.isAccessibleInLms);
  const suffering = myLeads.filter((l) => l.suffering.active);
  const toHandle = myLeads.filter((l) => l.status === "A_TRAITER_EN_CONCESSION");
  const toCall = myLeads.filter((l) => l.status === "A_RAPPELER_PAR_LE_VENDEUR");
  const rdv = myLeads.filter((l) => ["EN_ATTENTE_DE_RENDEZ_VOUS", "RENDEZ_VOUS_A_CONFIRMER", "RENDEZ_VOUS_CONFIRME"].includes(l.status));
  const evaporated = leads.filter((l) => l.pedestrian.lane === "EVAPORATED");

  const kpis = [
    { label: "À traiter", value: toHandle.length, color: "#132238", onClick: () => setView("LEADS") },
    { label: "À rappeler", value: toCall.length, color: "#9B7EDE", onClick: () => setView("LEADS") },
    { label: "RDV", value: rdv.length, color: "#5D9CEC", onClick: () => setView("LEADS") },
    { label: "En souffrance", value: suffering.length, color: "#E94E77", onClick: () => setView("LEADS") },
    { label: "Évaporés", value: evaporated.length, color: "#6B7280", onClick: () => setView("LEADS") },
  ];

  const member = preset.config.team.find((m) => m.id === session.memberId);

  return (
    <div className="p-4 overflow-y-auto h-full">
      {/* Bienvenue */}
      <div className="mb-5">
        <h2 className="text-base font-semibold" style={{ color: "#132238" }}>
          Tableau de bord
        </h2>
        {member && (
          <p className="text-sm text-gray-500 mt-0.5">
            {member.displayName} · {member.role}
          </p>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-5 gap-3 mb-5">
        {kpis.map((kpi) => (
          <button
            key={kpi.label}
            onClick={kpi.onClick}
            className="rounded-xl p-3 text-left transition-transform hover:scale-105"
            style={{ background: "white", border: "1px solid #E5E7EB" }}
          >
            <div className="text-2xl font-bold" style={{ color: kpi.color }}>{kpi.value}</div>
            <div className="text-xs text-gray-500 mt-1">{kpi.label}</div>
          </button>
        ))}
      </div>

      {/* Leads en souffrance */}
      {suffering.length > 0 && (
        <div className="rounded-xl border p-4 mb-4" style={{ borderColor: "#FECDD3", background: "#FFF1F2" }}>
          <h3 className="text-sm font-semibold mb-3 flex items-center gap-2" style={{ color: "#E94E77" }}>
            <span className="w-5 h-5 rounded-full bg-rose-500 text-white text-[10px] flex items-center justify-center font-bold">
              {suffering.length}
            </span>
            Leads en souffrance
          </h3>
          <div className="space-y-2">
            {suffering.slice(0, 3).map((l) => (
              <button
                key={l.id}
                className="w-full text-left flex items-center gap-2 text-xs"
                onClick={() => { useGameStore.getState().selectLead(l.id); }}
              >
                <span
                  className="text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full flex-shrink-0"
                  style={{ background: "#E94E77" }}
                >
                  {l.suffering.currentType}
                </span>
                <span style={{ color: "#132238" }}>
                  {`${l.client.firstName || ""} ${l.client.lastName || ""}`.trim() || `#${l.id}`}
                </span>
              </button>
            ))}
            {suffering.length > 3 && (
              <button onClick={() => setView("LEADS")} className="text-xs underline" style={{ color: "#E94E77" }}>
                Voir tous ({suffering.length})
              </button>
            )}
          </div>
        </div>
      )}

      {/* Score */}
      <div className="rounded-xl border p-4" style={{ borderColor: "#E5E7EB" }}>
        <h3 className="text-sm font-semibold mb-2" style={{ color: "#132238" }}>Score de session</h3>
        <div className="flex items-end gap-2">
          <span className="text-3xl font-bold" style={{ color: "#1496B7" }}>{gameState.score}</span>
          <span className="text-sm text-gray-400 mb-1">pts</span>
        </div>
        <div className="text-xs text-gray-500 mt-1">
          Pauses maîtrisées : {gameState.composure.controlledBreaks} · Commission : {gameState.commissionEur.toLocaleString("fr-FR")} €
        </div>
      </div>
    </div>
  );
}

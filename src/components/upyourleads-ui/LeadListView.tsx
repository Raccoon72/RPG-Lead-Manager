"use client";

import { useState, useMemo } from "react";
import { useGameStore, getPreset } from "@/store/game-store";
import type { LeadState, LeadStatus } from "@/schemas/lead-state";
import { areCoordinatesMasked } from "@/engine/infomediary-street";

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const STATUS_LABELS: Record<LeadStatus, string> = {
  A_TRAITER_EN_CONCESSION: "À traiter",
  A_RAPPELER_PAR_LE_VENDEUR: "À rappeler",
  EN_ATTENTE_DE_RENDEZ_VOUS: "RDV à venir",
  RENDEZ_VOUS_A_CONFIRMER: "RDV à confirmer",
  RENDEZ_VOUS_CONFIRME: "RDV confirmé",
  EN_ATTENTE_RETOUR_PROPOSITION: "Proposition envoyée",
  CLOS_SUCCES: "Succès",
  CLOS_ECHEC: "Échec",
  EVAPORE: "Parti chez la concurrence",
};

function timeRemainingLabel(lead: LeadState, simMs: number): { label: string; color: string } {
  if (!lead.evaporationDeadlineAt) return { label: "—", color: "#9CA3AF" };
  const remaining = Date.parse(lead.evaporationDeadlineAt) - simMs;
  if (remaining <= 0) return { label: "Évaporé", color: "#EF4444" };
  const totalMin = Math.floor(remaining / 60000);
  if (totalMin < 60) return { label: `${totalMin}m`, color: totalMin < 30 ? "#EF4444" : "#F59E0B" };
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return { label: `${h}h${m > 0 ? m + "m" : ""}`, color: "#58C496" };
}

function receptivityIcon(r: string): string {
  return r === "HOT" ? "🔥" : r === "WARM" ? "⛅" : r === "COLD" ? "❄️" : "NC";
}

/* -------------------------------------------------------------------------- */
/* Filtres                                                                    */
/* -------------------------------------------------------------------------- */

type FilterKey = "TOUS" | "MES_LEADS" | "SOUFFRANCE" | "A_TRAITER" | "A_RAPPELER" | "RDV" | "PROPOSITION" | "SVI" | "EMILY";

const FILTER_LABELS: Record<FilterKey, string> = {
  TOUS: "Tous",
  MES_LEADS: "Mes leads",
  SOUFFRANCE: "En souffrance",
  A_TRAITER: "À traiter",
  A_RAPPELER: "À rappeler",
  RDV: "RDV",
  PROPOSITION: "Proposition",
  SVI: "SVI",
  EMILY: "E-MILY",
};

export default function LeadListView() {
  const session = useGameStore((s) => s.session);
  const gameState = useGameStore((s) => s.gameState);
  const selectLead = useGameStore((s) => s.selectLead);

  const [activeFilter, setActiveFilter] = useState<FilterKey>("TOUS");
  const preset = useMemo(() => (session ? getPreset(session.slug) : null), [session]);

  if (!gameState || !session || !preset) return null;

  const simMs = gameState.simMs;

  const filtered = useMemo(() => {
    let leads = gameState.leads.filter((l) => l.isAccessibleInLms);
    switch (activeFilter) {
      case "MES_LEADS": leads = leads.filter((l) => l.assignedMemberId === session.memberId); break;
      case "SOUFFRANCE": leads = leads.filter((l) => l.suffering.active); break;
      case "A_TRAITER": leads = leads.filter((l) => l.status === "A_TRAITER_EN_CONCESSION"); break;
      case "A_RAPPELER": leads = leads.filter((l) => l.status === "A_RAPPELER_PAR_LE_VENDEUR"); break;
      case "RDV": leads = leads.filter((l) => ["EN_ATTENTE_DE_RENDEZ_VOUS", "RENDEZ_VOUS_A_CONFIRMER", "RENDEZ_VOUS_CONFIRME"].includes(l.status)); break;
      case "PROPOSITION": leads = leads.filter((l) => l.status === "EN_ATTENTE_RETOUR_PROPOSITION"); break;
      case "SVI": leads = leads.filter((l) => areCoordinatesMasked(l)); break;
      case "EMILY": leads = leads.filter((l) => l.emily !== null); break;
    }
    // Leads évaporés en bas, sinon trier par temps restant ASC
    return [...leads].sort((a, b) => {
      if (a.pedestrian.lane === "EVAPORATED" && b.pedestrian.lane !== "EVAPORATED") return 1;
      if (b.pedestrian.lane === "EVAPORATED" && a.pedestrian.lane !== "EVAPORATED") return -1;
      const tA = a.evaporationDeadlineAt ? Date.parse(a.evaporationDeadlineAt) : Infinity;
      const tB = b.evaporationDeadlineAt ? Date.parse(b.evaporationDeadlineAt) : Infinity;
      return tA - tB;
    });
  }, [gameState.leads, activeFilter, session.memberId, simMs]);

  function memberName(id: string | null): string {
    if (!id || !preset) return "Non affecté";
    return preset.config.team.find((m) => m.id === id)?.displayName ?? id;
  }

  function infomediaryLabel(id: string): string {
    if (!preset) return id;
    return preset.config.infomediaries.find((i) => i.id === id)?.label ?? id;
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Titre */}
      <div className="px-4 py-3 border-b flex-shrink-0" style={{ borderColor: "#E5E7EB" }}>
        <h2 className="font-semibold text-sm" style={{ color: "#132238" }}>Gestion des leads</h2>
      </div>

      {/* Filtres */}
      <div
        className="flex gap-1.5 px-4 py-2 overflow-x-auto flex-shrink-0 border-b"
        style={{ borderColor: "#E5E7EB" }}
      >
        {(Object.entries(FILTER_LABELS) as [FilterKey, string][]).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setActiveFilter(key)}
            className="text-xs px-2.5 py-1 rounded-full whitespace-nowrap transition-colors flex-shrink-0"
            style={{
              background: activeFilter === key ? "#E94E77" : "#F4F5F7",
              color: activeFilter === key ? "white" : "#4B5563",
              fontWeight: activeFilter === key ? "600" : "400",
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Liste */}
      <div className="flex-1 overflow-y-auto">
        {filtered.length === 0 && (
          <div className="flex items-center justify-center h-32 text-sm text-gray-400">
            Aucun lead dans ce filtre
          </div>
        )}
        {filtered.map((lead) => {
          const timeInfo = timeRemainingLabel(lead, simMs);
          const isEvap = lead.pedestrian.lane === "EVAPORATED";
          const isMasked = areCoordinatesMasked(lead);

          return (
            <button
              key={lead.id}
              onClick={() => selectLead(lead.id)}
              className="w-full text-left flex items-center gap-3 px-4 py-3 border-b hover:bg-gray-50 transition-colors"
              style={{
                borderColor: "#F3F4F6",
                opacity: isEvap ? 0.5 : 1,
                background: isEvap ? "#F9FAFB" : "white",
              }}
            >
              {/* Pastille souffrance */}
              <div className="flex-shrink-0 relative">
                <div
                  className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold"
                  style={{ background: isEvap ? "#9CA3AF" : "#132238" }}
                >
                  {isMasked ? "?" : (lead.client.firstName?.[0] ?? "?") + (lead.client.lastName?.[0] ?? "")}
                </div>
                {lead.suffering.active && !isEvap && (
                  <div
                    className="absolute -top-1 -right-1 w-4 h-4 rounded-full text-white text-[8px] font-bold flex items-center justify-center"
                    style={{ background: "#E94E77" }}
                  >
                    S
                  </div>
                )}
                {isEvap && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="text-sm">🔒</span>
                  </div>
                )}
              </div>

              {/* Infos principales */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-medium text-sm truncate" style={{ color: "#132238" }}>
                    {isMasked
                      ? "Coordonnées masquées"
                      : `${lead.client.firstName || ""} ${lead.client.lastName || ""}`.trim() || `#${lead.id}`}
                  </span>
                  <span className="text-[10px] text-gray-400">#{lead.id}</span>
                  {lead.svi && <span className="text-[9px] px-1 py-0.5 rounded text-white font-semibold flex-shrink-0" style={{ background: "#9B7EDE" }}>SVI</span>}
                  {lead.emily && <span className="text-[9px] px-1 py-0.5 rounded text-white font-semibold flex-shrink-0" style={{ background: "#1496B7" }}>E</span>}
                  <span className="text-sm ml-auto">{receptivityIcon(lead.client.receptivity)}</span>
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                  <span className="text-[10px] text-gray-500 truncate">
                    {infomediaryLabel(lead.campaign.infomediaryId)} · {memberName(lead.assignedMemberId)}
                  </span>
                </div>
              </div>

              {/* Statut + temps restant */}
              <div className="flex flex-col items-end gap-1 flex-shrink-0">
                <span className="text-[10px] text-gray-500">
                  {STATUS_LABELS[lead.status] ?? lead.status}
                </span>
                {!isEvap && (
                  <span className="text-[11px] font-semibold tabular-nums" style={{ color: timeInfo.color }}>
                    {timeInfo.label}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

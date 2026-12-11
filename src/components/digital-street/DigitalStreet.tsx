"use client";

import { useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useGameStore, getPreset } from "@/store/game-store";
import type { LeadState } from "@/schemas/lead-state";
import { areCoordinatesMasked } from "@/engine/infomediary-street";

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function laneColor(progress: number, hasSuffering: boolean): string {
  if (hasSuffering) return "#E94E77";
  if (progress < 0.33) return "#58C496";
  if (progress < 0.66) return "#F59E0B";
  return "#EF4444";
}

function infomediaryShortLabel(label: string): string {
  if (label.length <= 8) return label;
  return label.slice(0, 7) + "…";
}

/* -------------------------------------------------------------------------- */
/* Piéton individuel                                                          */
/* -------------------------------------------------------------------------- */

function Pedestrian({ lead, onClick }: { lead: LeadState; onClick: () => void }) {
  const { pedestrian, client, suffering, svi, emily } = lead;
  const isMasked = areCoordinatesMasked(lead);
  const color = laneColor(pedestrian.progress, suffering.active);

  if (pedestrian.lane === "EVAPORATED") return null;

  const isWaiting = pedestrian.lane === "WAITING_ROOM";
  const leftPct = isWaiting ? 90 : Math.min(87, pedestrian.progress * 87);

  return (
    <motion.button
      layout
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{
        opacity: 1,
        scale: 1,
        x: `${leftPct}%`,
        y: isWaiting ? "-8px" : "0px",
      }}
      transition={{ type: "spring", stiffness: 60, damping: 20 }}
      onClick={onClick}
      title={isMasked ? "Coordonnées masquées (SVI)" : `${client.firstName || ""} ${client.lastName || ""}`.trim() || `#${lead.id}`}
      className="absolute top-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 cursor-pointer hover:scale-110 transition-transform"
      style={{ left: 0 }}
    >
      {/* Badges */}
      <div className="flex gap-0.5">
        {suffering.active && (
          <span className="text-white text-[8px] font-bold px-1 rounded-full" style={{ background: "#E94E77" }}>S</span>
        )}
        {svi && !svi.coordinatesUnlocked && (
          <span className="text-white text-[8px] font-bold px-1 rounded-full" style={{ background: "#9B7EDE" }}>SVI</span>
        )}
        {emily && (
          <span className="text-white text-[8px] font-bold px-1 rounded-full" style={{ background: "#1496B7" }}>E</span>
        )}
      </div>
      {/* Figurine */}
      <div
        className="w-7 h-7 rounded-full flex items-center justify-center text-white text-[10px] font-bold border-2 border-white shadow-md"
        style={{ background: color }}
      >
        {isMasked ? "?" : (client.firstName?.[0] ?? "?") + (client.lastName?.[0] ?? "")}
      </div>
      {/* Barre de progression sous la figurine */}
      <div className="w-7 h-0.5 rounded-full bg-white/30 overflow-hidden">
        <div
          className="h-full rounded-full"
          style={{ width: `${pedestrian.progress * 100}%`, background: color }}
        />
      </div>
    </motion.button>
  );
}

/* -------------------------------------------------------------------------- */
/* Portail infomédiaire                                                       */
/* -------------------------------------------------------------------------- */

function InfomediaryPortal({ label, color, count }: { label: string; color: string; count: number }) {
  return (
    <div className="flex items-center gap-1.5 mb-1">
      <div
        className="w-6 h-6 rounded flex items-center justify-center text-white text-[8px] font-bold flex-shrink-0"
        style={{ background: color }}
      >
        {label[0]}
      </div>
      <span className="text-[9px] text-white/70 leading-none">{infomediaryShortLabel(label)}</span>
      {count > 0 && (
        <span className="text-[8px] font-bold text-white bg-white/20 rounded-full px-1">{count}</span>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Rue principale                                                             */
/* -------------------------------------------------------------------------- */

export default function DigitalStreet() {
  const session = useGameStore((s) => s.session);
  const gameState = useGameStore((s) => s.gameState);
  const selectLead = useGameStore((s) => s.selectLead);

  const preset = useMemo(() => (session ? getPreset(session.slug) : null), [session]);

  if (!gameState || !preset) return null;

  const activeLeads = gameState.leads.filter(
    (l) => l.isAccessibleInLms && l.pedestrian.lane !== "EVAPORATED" && l.pedestrian.lane !== "CONVERTED",
  );

  const waitingLeads = activeLeads.filter((l) => l.pedestrian.lane === "WAITING_ROOM");
  const streetLeads = activeLeads.filter((l) => l.pedestrian.lane !== "WAITING_ROOM");

  const infomediaryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const l of streetLeads) {
      const id = l.pedestrian.portalInfomediaryId;
      counts[id] = (counts[id] ?? 0) + 1;
    }
    return counts;
  }, [streetLeads]);

  function handlePedestrianClick(lead: LeadState) {
    alert(
      `${lead.client.firstName || ""} ${lead.client.lastName || ""} (#${lead.id})\n` +
      `Retrouvez ce lead dans « Gestion des leads » en bas pour l'intercepter.`,
    );
  }

  return (
    <div
      className="flex flex-col flex-shrink-0 overflow-hidden"
      style={{ background: "#0F1B2D", height: "28vh", minHeight: "160px" }}
    >
      <div className="flex h-full">
        {/* Portails infomédiaires (gauche) */}
        <div
          className="flex flex-col justify-center px-2 py-2 overflow-y-auto flex-shrink-0"
          style={{ width: "120px", borderRight: "1px solid rgba(255,255,255,0.08)" }}
        >
          <div className="text-[8px] text-white/30 uppercase tracking-widest mb-2 font-semibold">Portails</div>
          {preset.config.infomediaries.map((inf) => (
            <InfomediaryPortal
              key={inf.id}
              label={inf.label}
              color={inf.portalColor ?? "#4B5563"}
              count={infomediaryCounts[inf.id] ?? 0}
            />
          ))}
        </div>

        {/* Couloir temporel */}
        <div className="flex-1 relative overflow-hidden">
          {/* Zones colorées (fond) */}
          <div className="absolute inset-0 flex">
            <div className="flex-1 opacity-10" style={{ background: "#58C496" }} />
            <div className="flex-1 opacity-10" style={{ background: "#F59E0B" }} />
            <div className="flex-1 opacity-10" style={{ background: "#EF4444" }} />
          </div>

          {/* Labels de zones */}
          <div className="absolute top-1 left-0 right-0 flex text-[8px] text-white/30 font-semibold uppercase tracking-widest">
            <span className="flex-1 text-center">Vert</span>
            <span className="flex-1 text-center">Orange</span>
            <span className="flex-1 text-center">Rouge</span>
          </div>

          {/* Piétons en rue */}
          <div className="absolute inset-0" style={{ top: "16px" }}>
            <AnimatePresence>
              {streetLeads.map((lead) => (
                <Pedestrian key={lead.id} lead={lead} onClick={() => handlePedestrianClick(lead)} />
              ))}
            </AnimatePresence>
          </div>
        </div>

        {/* Salle d'attente + Porte Concurrence */}
        <div
          className="flex flex-col items-center justify-between py-2 px-2 flex-shrink-0"
          style={{ width: "80px", borderLeft: "1px solid rgba(255,255,255,0.08)" }}
        >
          <div className="text-center">
            <div className="text-[8px] text-white/30 uppercase tracking-widest mb-1">Attente</div>
            <div className="flex flex-wrap gap-0.5 justify-center">
              {waitingLeads.map((l) => (
                <div
                  key={l.id}
                  className="w-5 h-5 rounded-full flex items-center justify-center text-white text-[8px] font-bold cursor-pointer hover:scale-110"
                  style={{ background: "#5D9CEC" }}
                  onClick={() => selectLead(l.id)}
                  title={`${l.client.firstName || ""} #${l.id}`}
                >
                  {(l.client.firstName?.[0] ?? "?") + (l.client.lastName?.[0] ?? "")}
                </div>
              ))}
              {waitingLeads.length === 0 && (
                <div className="text-[8px] text-white/20">—</div>
              )}
            </div>
          </div>
          <div className="text-center">
            <div
              className="text-[8px] text-white/50 font-semibold border border-dashed border-red-500/40 rounded px-1 py-1"
              style={{ background: "rgba(239,68,68,0.08)" }}
            >
              🚪 Concurrence
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

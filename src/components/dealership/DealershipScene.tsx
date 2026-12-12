"use client";

import { useState, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useGameStore, getPreset } from "@/store/game-store";
import type { LeadState } from "@/schemas/lead-state";
import LeadActionPanel from "./LeadActionPanel";

/* -------------------------------------------------------------------------- */
/* Helpers                                                                     */
/* -------------------------------------------------------------------------- */

function urgencyColor(lead: LeadState): string {
  if (lead.pedestrian.lane === "EVAPORATED") return "#9CA3AF";
  if (lead.pedestrian.lane === "CONVERTED") return "#58C496";
  if (lead.pedestrian.lane === "WAITING_ROOM") return "#5D9CEC";
  if (lead.pedestrian.lane === "RED") return "#E94E77";
  if (lead.pedestrian.lane === "ORANGE") return "#F59E0B";
  return "#132238";
}

/** Position % dans la scène selon l'état du piéton. */
function leadPosition(lead: LeadState): { x: number; y: number } {
  // Y déterministe pour éviter le chevauchement
  const y = 20 + ((lead.id * 37 + 7) % 55);
  if (lead.pedestrian.lane === "EVAPORATED") return { x: 91, y };
  if (lead.pedestrian.lane === "CONVERTED") return { x: 75, y };
  if (lead.pedestrian.lane === "WAITING_ROOM") return { x: 58, y };
  // GREEN / ORANGE / RED : avance selon le progress (15% → 82%)
  const x = 15 + lead.pedestrian.progress * 67;
  return { x, y };
}

/* -------------------------------------------------------------------------- */
/* Composants personnages                                                      */
/* -------------------------------------------------------------------------- */

function PersonBody({ color, size = 20, walking = false }: { color: string; size?: number; walking?: boolean }) {
  return (
    <motion.div
      animate={walking ? { y: [0, -4, 0, -3, 0] } : { y: [0, -1.5, 0] }}
      transition={{ repeat: Infinity, duration: walking ? 0.5 : 2.5, ease: "easeInOut" }}
      style={{ display: "flex", flexDirection: "column", alignItems: "center" }}
    >
      {/* Tête */}
      <div style={{ width: size, height: size, borderRadius: "50%", background: color }} />
      {/* Corps */}
      <div style={{ width: size * 0.65, height: size * 1.1, background: color, borderRadius: 4, marginTop: 2 }} />
    </motion.div>
  );
}

function SufferingBadge() {
  return (
    <motion.div
      animate={{ scale: [1, 1.4, 1] }}
      transition={{ repeat: Infinity, duration: 0.8 }}
      style={{
        position: "absolute", top: -7, right: -9,
        background: "#E94E77", color: "white",
        borderRadius: "50%", width: 14, height: 14,
        fontSize: 7, fontWeight: 800,
        display: "flex", alignItems: "center", justifyContent: "center",
        boxShadow: "0 0 6px rgba(233,78,119,0.5)",
      }}
    >
      S
    </motion.div>
  );
}

/** Personnage d'ambiance (vendeur / secrétaire) — bouge dans sa zone */
function AmbientStaff({ color, baseLeft, baseTop, amplitude = 30, period = 5 }: {
  color: string; baseLeft: string; baseTop: string; amplitude?: number; period?: number;
}) {
  return (
    <motion.div
      style={{ position: "absolute", left: baseLeft, top: baseTop, pointerEvents: "none" }}
      animate={{ x: [-amplitude / 2, amplitude / 2, -amplitude / 2] }}
      transition={{ repeat: Infinity, duration: period, ease: "easeInOut" }}
    >
      <PersonBody color={color} size={16} walking />
    </motion.div>
  );
}

/* -------------------------------------------------------------------------- */
/* Scène principale                                                            */
/* -------------------------------------------------------------------------- */

export default function DealershipScene() {
  const session = useGameStore((s) => s.session);
  const gameState = useGameStore((s) => s.gameState);
  const selectLead = useGameStore((s) => s.selectLead);

  const [panelLeadId, setPanelLeadId] = useState<number | null>(null);

  const preset = session ? getPreset(session.slug) : null;
  const leads = gameState?.leads ?? [];
  const activeLeads = leads.filter((l) => l.pedestrian.lane !== "EVAPORATED");

  /* Marge perdue calculée depuis les leads évaporés × ROI config */
  const lostMarginEur = useMemo(() => {
    const evaporated = leads.filter((l) => l.pedestrian.lane === "EVAPORATED").length;
    const roi = preset?.config.roi ?? { appointmentToSaleRate: 0.3, averageMarginPerSaleEur: 1000 };
    return Math.round(evaporated * roi.appointmentToSaleRate * roi.averageMarginPerSaleEur);
  }, [leads, preset]);

  const urgentCount = leads.filter((l) => l.pedestrian.lane === "RED").length;

  const panelLead = panelLeadId !== null ? leads.find((l) => l.id === panelLeadId) ?? null : null;

  function handleLeadClick(lead: LeadState) {
    if (panelLeadId === lead.id) {
      setPanelLeadId(null);
    } else {
      setPanelLeadId(lead.id);
    }
  }

  function handleOpenFull(leadId: number) {
    selectLead(leadId);
    setPanelLeadId(null);
  }

  return (
    <div style={{ position: "relative", width: "100%", height: "100%", overflow: "hidden" }}>

      {/* ── Zones de fond ─────────────────────────────────────────────────── */}

      {/* Flux entrants */}
      <div style={{
        position: "absolute", left: 0, top: 0, width: "15%", height: "100%",
        background: "linear-gradient(to right, #EEF2FF, #F4F5FF)",
        borderRight: "1px dashed #C7D2FE",
      }}>
        <div style={{ padding: "6px 4px", fontSize: 8, color: "#6366F1", fontWeight: 700, textAlign: "center", letterSpacing: 1 }}>
          FLUX ENTRANTS
        </div>
        <div style={{ padding: "0 6px", display: "flex", flexDirection: "column", gap: 4, marginTop: 4 }}>
          {(preset?.config.infomediaries ?? []).slice(0, 5).map((im) => (
            <div key={im.id} style={{
              padding: "3px 6px", background: "white", borderRadius: 5,
              fontSize: 7, color: "#132238", fontWeight: 600,
              border: "1px solid #E5E7EB",
              display: "flex", alignItems: "center", gap: 4,
            }}>
              {im.type === "CALLBOT_DEBORDEMENT" && <span style={{ width: 6, height: 6, borderRadius: "50%", background: "#9B7EDE", flexShrink: 0 }} />}
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{im.label}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Showroom */}
      <div style={{
        position: "absolute", left: "15%", top: 0, width: "50%", height: "100%",
        background: "#FAFAF7",
      }}>
        <div style={{
          position: "absolute", top: 8, left: "50%", transform: "translateX(-50%)",
          fontSize: 8, color: "#92400E", fontWeight: 700, letterSpacing: 2,
          textTransform: "uppercase", pointerEvents: "none",
        }}>
          Showroom
        </div>
        {/* Voitures déco */}
        <div style={{ position: "absolute", bottom: 20, left: "20%", fontSize: 20, opacity: 0.15 }}>🚗</div>
        <div style={{ position: "absolute", bottom: 20, left: "50%", fontSize: 22, opacity: 0.12 }}>🚙</div>
        {/* Salle d'attente */}
        <div style={{
          position: "absolute", right: "5%", bottom: "15%", width: "22%", height: "30%",
          background: "rgba(93,156,236,0.08)", borderRadius: 8,
          border: "1px dashed #93C5FD",
        }}>
          <div style={{ fontSize: 7, color: "#5D9CEC", textAlign: "center", paddingTop: 4, fontWeight: 600 }}>Salle d&apos;attente</div>
        </div>
      </div>

      {/* Bureaux vendeurs */}
      <div style={{
        position: "absolute", left: "65%", top: 0, width: "20%", height: "100%",
        background: "linear-gradient(to right, #F0FDF4, #F7FFF9)",
        borderLeft: "1px dashed #86EFAC",
      }}>
        <div style={{ padding: "6px 4px", fontSize: 8, color: "#166534", fontWeight: 700, textAlign: "center", letterSpacing: 1 }}>
          BUREAUX
        </div>
      </div>

      {/* Sortie concurrence */}
      <div style={{
        position: "absolute", right: 0, top: 0, width: "15%", height: "100%",
        background: "linear-gradient(to right, #FFF5F5, #FEF2F2)",
        borderLeft: "1px dashed #FCA5A5",
      }}>
        <div style={{ padding: "6px 2px", fontSize: 7, color: "#991B1B", fontWeight: 700, textAlign: "center" }}>
          → CONCURRENCE
        </div>
        <div style={{ position: "absolute", bottom: 20, left: "50%", transform: "translateX(-50%)", fontSize: 18, opacity: 0.3 }}>🚪</div>
      </div>

      {/* ── Compteurs HUD dans la scène ───────────────────────────────────── */}
      <div style={{ position: "absolute", top: 8, right: 8, display: "flex", gap: 8, zIndex: 20 }}>
        {lostMarginEur > 0 && (
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            style={{
              background: "rgba(26,10,10,0.9)", color: "#F87171",
              borderRadius: 10, padding: "4px 10px", fontSize: 12, fontWeight: 700,
              border: "1px solid #7F1D1D", backdropFilter: "blur(4px)",
            }}
          >
            −{lostMarginEur.toLocaleString("fr-FR")} € perdus
          </motion.div>
        )}
        {urgentCount > 0 && (
          <motion.div
            animate={{ scale: [1, 1.08, 1] }}
            transition={{ repeat: Infinity, duration: 1.2 }}
            style={{
              background: "rgba(233,78,119,0.9)", color: "white",
              borderRadius: 10, padding: "4px 10px", fontSize: 12, fontWeight: 700,
            }}
          >
            🔴 {urgentCount} urgent{urgentCount > 1 ? "s" : ""}
          </motion.div>
        )}
      </div>

      {/* ── Personnages d'ambiance ─────────────────────────────────────────── */}
      <AmbientStaff color="#1496B7" baseLeft="68%" baseTop="25%" amplitude={25} period={4.5} />
      <AmbientStaff color="#1496B7" baseLeft="72%" baseTop="58%" amplitude={20} period={6} />
      <AmbientStaff color="#58C496" baseLeft="17%" baseTop="45%" amplitude={15} period={5.5} />

      {/* ── Leads évaporés (fantômes qui disparaissent) ───────────────────── */}
      {leads.filter((l) => l.pedestrian.lane === "EVAPORATED").slice(-3).map((lead) => {
        const y = 20 + ((lead.id * 37 + 7) % 55);
        return (
          <motion.div
            key={`evap-${lead.id}`}
            style={{ position: "absolute", left: "91%", top: `${y}%`, pointerEvents: "none" }}
            initial={{ opacity: 0.6, x: 0 }}
            animate={{ opacity: 0, x: 30 }}
            transition={{ duration: 2, delay: 0.5 }}
          >
            <PersonBody color="#D1D5DB" size={16} />
          </motion.div>
        );
      })}

      {/* ── Leads actifs ──────────────────────────────────────────────────── */}
      {activeLeads.map((lead) => {
        const pos = leadPosition(lead);
        const color = urgencyColor(lead);
        const isWalking = ["GREEN", "ORANGE", "RED"].includes(lead.pedestrian.lane);
        const isSelected = lead.id === panelLeadId;

        return (
          <motion.div
            key={lead.id}
            style={{ position: "absolute", cursor: "pointer", zIndex: isSelected ? 20 : 10 }}
            animate={{ left: `${pos.x}%`, top: `${pos.y}%` }}
            transition={{ type: "spring", damping: 18, stiffness: 50, duration: 2 }}
            onClick={() => handleLeadClick(lead)}
            whileHover={{ scale: 1.15 }}
            whileTap={{ scale: 0.9 }}
          >
            <div style={{ position: "relative" }}>
              <PersonBody color={color} size={isSelected ? 22 : 18} walking={isWalking} />
              {lead.pedestrian.sufferingBadge && <SufferingBadge />}
              {/* Prénom */}
              <div style={{
                fontSize: 7, color: "#555", textAlign: "center", marginTop: 2,
                whiteSpace: "nowrap", maxWidth: 44,
                overflow: "hidden", textOverflow: "ellipsis",
              }}>
                {lead.client.firstName}
              </div>
              {/* Halo sélection */}
              {isSelected && (
                <motion.div
                  style={{
                    position: "absolute", inset: -6, borderRadius: "50%",
                    border: "2px solid #E94E77", pointerEvents: "none",
                  }}
                  animate={{ opacity: [0.5, 1, 0.5] }}
                  transition={{ repeat: Infinity, duration: 1 }}
                />
              )}
            </div>
          </motion.div>
        );
      })}

      {/* ── Panel contextuel (slide-up au clic) ───────────────────────────── */}
      <AnimatePresence>
        {panelLead && (
          <motion.div
            key="lead-panel"
            initial={{ y: "100%" }}
            animate={{ y: 0 }}
            exit={{ y: "100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 220 }}
            style={{
              position: "absolute", bottom: 0, left: 0, right: 0,
              background: "white", borderRadius: "14px 14px 0 0",
              boxShadow: "0 -4px 24px rgba(0,0,0,0.13)",
              zIndex: 50,
            }}
          >
            <LeadActionPanel
              lead={panelLead}
              onClose={() => setPanelLeadId(null)}
              onOpenFull={() => handleOpenFull(panelLead.id)}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

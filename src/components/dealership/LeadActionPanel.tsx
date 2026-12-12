"use client";

import { Phone, Calendar, Zap, ChevronRight, X } from "lucide-react";
import { useGameStore } from "@/store/game-store";
import type { LeadState } from "@/schemas/lead-state";

const LANE_LABELS: Record<string, { label: string; color: string; bg: string }> = {
  GREEN:        { label: "Lead entrant",      color: "#166534", bg: "#F0FDF4" },
  ORANGE:       { label: "Attente modérée",   color: "#92400E", bg: "#FFFBEB" },
  RED:          { label: "Urgent",            color: "#991B1B", bg: "#FEF2F2" },
  WAITING_ROOM: { label: "Salle d'attente",   color: "#1E40AF", bg: "#EFF6FF" },
  CONVERTED:    { label: "Converti",          color: "#166534", bg: "#F0FDF4" },
  EVAPORATED:   { label: "Parti",             color: "#6B7280", bg: "#F9FAFB" },
};

interface Props {
  lead: LeadState;
  onClose: () => void;
  onOpenFull: () => void;
}

export default function LeadActionPanel({ lead, onClose, onOpenFull }: Props) {
  const scheduleCallback = useGameStore((s) => s.scheduleCallback);
  const scheduleAppointment = useGameStore((s) => s.scheduleAppointment);
  const addToast = useGameStore((s) => s.addToast);

  const lane = LANE_LABELS[lead.pedestrian.lane] ?? LANE_LABELS.GREEN!;
  const name = `${lead.client.firstName} ${lead.client.lastName}`;

  function handleCallback() {
    const simMs = Date.now() + 30 * 60 * 1000; // +30 min simulées
    scheduleCallback(lead.id, simMs);
    addToast({ type: "INFO", label: `Rappel planifié pour ${lead.client.firstName}` });
    onClose();
  }

  function handleAppointment() {
    const simMs = Date.now() + 60 * 60 * 1000;
    scheduleAppointment(lead.id, simMs);
    addToast({ type: "INFO", label: `RDV planifié pour ${lead.client.firstName}` });
    onClose();
  }

  return (
    <div style={{ padding: "14px 16px 16px" }}>
      {/* Handle bar */}
      <div style={{ width: 36, height: 4, background: "#E5E7EB", borderRadius: 2, margin: "0 auto 12px" }} />

      {/* Header */}
      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", marginBottom: 12 }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 15, color: "#132238" }}>{name}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4 }}>
            <span style={{
              fontSize: 10, fontWeight: 600, padding: "2px 8px", borderRadius: 20,
              color: lane.color, background: lane.bg,
            }}>
              {lane.label}
            </span>
            <span style={{ fontSize: 10, color: "#9CA3AF" }}>
              {lead.client.univers} · {lead.campaign.infomediaryId}
            </span>
          </div>
        </div>
        <button onClick={onClose} style={{ padding: 4, borderRadius: 6, background: "#F3F4F6", border: "none", cursor: "pointer" }}>
          <X size={14} color="#6B7280" />
        </button>
      </div>

      {/* 3 actions principales */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8, marginBottom: 12 }}>
        <ActionBtn
          icon={<Phone size={16} />}
          label="Rappel"
          color="#9B7EDE"
          onClick={handleCallback}
        />
        <ActionBtn
          icon={<Calendar size={16} />}
          label="RDV"
          color="#5D9CEC"
          onClick={handleAppointment}
        />
        <ActionBtn
          icon={<Zap size={16} />}
          label="Action"
          color="#132238"
          onClick={onOpenFull}
        />
      </div>

      {/* Ouvrir le dossier complet */}
      <button
        onClick={onOpenFull}
        style={{
          width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "10px 14px", borderRadius: 10, background: "#F9FAFB",
          border: "1px solid #E5E7EB", cursor: "pointer",
          fontSize: 12, color: "#374151", fontWeight: 600,
        }}
      >
        <span>Ouvrir le dossier complet</span>
        <ChevronRight size={14} color="#9CA3AF" />
      </button>
    </div>
  );
}

function ActionBtn({ icon, label, color, onClick }: {
  icon: React.ReactNode; label: string; color: string; onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      style={{
        display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
        gap: 5, padding: "10px 4px", borderRadius: 10, border: "none",
        background: color, color: "white", cursor: "pointer",
        fontSize: 11, fontWeight: 600,
      }}
    >
      {icon}
      {label}
    </button>
  );
}

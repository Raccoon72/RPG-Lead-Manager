"use client";

import { useState, useMemo } from "react";
import { X, Phone } from "lucide-react";
import { useGameStore, getPreset } from "@/store/game-store";
import { DIALOGUE_ARCHETYPES } from "@/presets/dialogues";
import type { DialogueArchetype } from "@/schemas/dialogue";

export default function CallWidget() {
  const session = useGameStore((s) => s.session);
  const gameState = useGameStore((s) => s.gameState);
  const closeCallWidget = useGameStore((s) => s.closeCallWidget);

  const [phase, setPhase] = useState<"RINGING" | "LIVE" | "VOICEMAIL" | "DONE">("RINGING");
  const [result, setResult] = useState<string | null>(null);
  const [selectedPosture, setSelectedPosture] = useState<string | null>(null);

  const preset = useMemo(() => (session ? getPreset(session.slug) : null), [session]);

  if (!gameState || !session || !preset) return null;

  const lead = gameState.leads.find((l) => l.id === gameState.callWidgetLeadId);
  if (!lead) return null;

  // Choisir un archétype selon l'univers du lead
  const archetype: DialogueArchetype | undefined = useMemo(() => {
    const candidates = DIALOGUE_ARCHETYPES.filter((a) => a.univers.includes(lead.client.univers));
    if (candidates.length === 0) return DIALOGUE_ARCHETYPES[0];
    return candidates[Math.floor(Math.random() * candidates.length)];
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lead.id]);

  if (!archetype) return null;

  function handleDecrocher() {
    setPhase(archetype!.kind === "LIVE_CALL" ? "LIVE" : "VOICEMAIL");
  }

  function handlePosture(postureId: string) {
    if (archetype?.kind !== "LIVE_CALL") return;
    const posture = archetype.postures.find((p) => p.id === postureId);
    if (!posture) return;
    setSelectedPosture(postureId);
    setResult(posture.debrief);
    setPhase("DONE");
  }

  return (
    <div
      className="absolute right-3 bottom-3 z-30 rounded-xl shadow-xl border w-72 overflow-hidden"
      style={{ background: "white", borderColor: "#E5E7EB" }}
    >
      {/* Header */}
      <div
        className="flex items-center justify-between px-3 py-2 text-white"
        style={{ background: "#132238" }}
      >
        <div className="flex items-center gap-2">
          <Phone size={14} />
          <span className="text-sm font-semibold">Écoute Active Tactique</span>
        </div>
        <button onClick={closeCallWidget} className="hover:opacity-70">
          <X size={14} />
        </button>
      </div>

      <div className="p-3">
        {/* Contexte */}
        <div
          className="rounded-lg px-3 py-2 mb-3 text-xs"
          style={{ background: "#F4F5F7" }}
        >
          <div className="font-semibold mb-1" style={{ color: "#132238" }}>{archetype.label}</div>
          <div className="text-gray-500">{archetype.context}</div>
        </div>

        {/* Sonnerie */}
        {phase === "RINGING" && (
          <div className="text-center">
            <div className="text-3xl animate-bounce mb-2">📞</div>
            <p className="text-xs text-gray-500 mb-3">
              {`${lead.client.firstName || ""} ${lead.client.lastName || ""}`.trim() || `#${lead.id}`} sonne…
            </p>
            <button
              onClick={handleDecrocher}
              className="w-full py-2 rounded-lg text-white text-sm font-semibold"
              style={{ background: "#58C496" }}
            >
              Décrocher
            </button>
          </div>
        )}

        {/* Appel en direct */}
        {phase === "LIVE" && archetype.kind === "LIVE_CALL" && (
          <div>
            <div
              className="rounded-lg px-3 py-2 mb-3 text-xs italic"
              style={{ background: "#EEF2FF", color: "#4338CA" }}
            >
              « {archetype.clientOpening} »
            </div>
            <p className="text-xs text-gray-500 mb-2 font-medium">Choisissez votre posture :</p>
            <div className="space-y-1.5">
              {archetype.postures.map((p) => (
                <button
                  key={p.id}
                  onClick={() => handlePosture(p.id)}
                  className="w-full text-left px-3 py-2 rounded-lg border text-xs transition-colors hover:border-blue-300"
                  style={{ borderColor: "#E5E7EB" }}
                >
                  <span style={{ color: "#132238" }}>{p.sellerLine}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Messagerie vocale */}
        {phase === "VOICEMAIL" && archetype.kind === "VOICEMAIL" && (
          <div>
            <div
              className="rounded-lg px-3 py-2 mb-3 text-xs italic"
              style={{ background: "#F3F4F6", color: "#6B7280" }}
            >
              « {archetype.voicemailGreeting} »
            </div>
            <p className="text-xs text-gray-500 mb-2">
              Combo requis ({archetype.comboWindowMinutes}min) :
            </p>
            <div className="flex flex-wrap gap-1 mb-3">
              {archetype.requiredCombo.map((step) => (
                <span key={step} className="text-xs px-2 py-0.5 rounded-full text-white" style={{ background: "#1496B7" }}>
                  {step}
                </span>
              ))}
            </div>
            <button
              onClick={() => { setResult(archetype.successDebrief); setPhase("DONE"); }}
              className="w-full py-2 rounded-lg text-white text-xs font-semibold"
              style={{ background: "#1496B7" }}
            >
              Combo effectué
            </button>
          </div>
        )}

        {/* Résultat */}
        {phase === "DONE" && result && (
          <div>
            <div
              className="rounded-lg px-3 py-2 mb-3 text-xs"
              style={{ background: "#F0FDF4", color: "#166534" }}
            >
              {result}
            </div>
            <button
              onClick={closeCallWidget}
              className="w-full py-2 rounded-lg text-white text-xs font-semibold"
              style={{ background: "#132238" }}
            >
              Fermer
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

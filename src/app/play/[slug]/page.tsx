"use client";

import { useState, useEffect } from "react";
import { useRouter, useParams } from "next/navigation";
import { PRESET_REGISTRY, useGameStore } from "@/store/game-store";
import type { ScenarioPreset } from "@/schemas/scenario-preset";
import type { TeamMember } from "@/schemas/upyourleads-config";

/* -------------------------------------------------------------------------- */
/* Utilitaires                                                                */
/* -------------------------------------------------------------------------- */

function initials(displayName: string): string {
  return displayName.split(" ").map((w) => w[0] ?? "").slice(0, 2).join("").toUpperCase();
}

function getStoredPin(slug: string, memberId: string): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(`uyl-pin-${slug}-${memberId}`);
}

function storePin(slug: string, memberId: string, pin: string) {
  localStorage.setItem(`uyl-pin-${slug}-${memberId}`, pin);
}

/* -------------------------------------------------------------------------- */
/* Étapes de la connexion                                                     */
/* -------------------------------------------------------------------------- */

type Step = "CONCESSION" | "MEMBER" | "PIN";

export default function PlayAuthPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const router = useRouter();
  const initGame = useGameStore((s) => s.initGame);

  const [preset, setPreset] = useState<ScenarioPreset | null>(null);
  const [step, setStep] = useState<Step>("CONCESSION");
  const [selectedConcession, setSelectedConcession] = useState<string>("");
  const [selectedMember, setSelectedMember] = useState<TeamMember | null>(null);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const p = PRESET_REGISTRY[slug];
    if (!p) { router.replace("/"); return; }
    setPreset(p);
  }, [slug, router]);

  /* Chrono 10s affiché à l'étape PIN */
  useEffect(() => {
    if (step !== "PIN") return;
    setElapsed(0);
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [step]);

  if (!preset) return null;

  const concessions = preset.config.concessions;
  const membersForConcession = preset.config.team.filter(
    (m) => selectedConcession === "" || m.concessionIds.includes(selectedConcession),
  );

  function handleConcessionSelect(id: string) {
    setSelectedConcession(id);
    setStep("MEMBER");
  }

  function handleMemberSelect(member: TeamMember) {
    setSelectedMember(member);
    // Vérifier si le PIN est déjà stocké
    const stored = getStoredPin(slug, member.id);
    if (stored) {
      initGame(slug, selectedConcession, member.id);
      router.push(`/play/${slug}/game`);
    } else {
      setStep("PIN");
    }
  }

  function handlePinDigit(digit: string) {
    if (pin.length >= 4) return;
    const next = pin + digit;
    setPin(next);
    if (next.length === 4 && selectedMember) {
      storePin(slug, selectedMember.id, next);
      initGame(slug, selectedConcession, selectedMember.id);
      router.push(`/play/${slug}/game`);
    }
  }

  function handlePinBack() {
    setPin((p) => p.slice(0, -1));
    setError("");
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center" style={{ background: "#F4F5F7" }}>
      {/* Logo */}
      <div className="mb-8 flex items-center gap-2">
        <span className="text-2xl font-bold" style={{ color: "#132238" }}>Lead Manager</span>
        <span className="text-xs px-2 py-0.5 rounded-full text-white font-semibold" style={{ background: "#E94E77" }}>
          RPG
        </span>
      </div>

      <div className="bg-white rounded-xl border border-gray-200 shadow-sm w-full max-w-sm p-6">
        {/* Étape 1 : Concession */}
        {step === "CONCESSION" && (
          <>
            <h2 className="text-lg font-semibold mb-1" style={{ color: "#132238" }}>
              Choisissez votre concession
            </h2>
            <p className="text-sm text-gray-500 mb-4">{preset.label}</p>
            <div className="space-y-2">
              {concessions.map((c) => (
                <button
                  key={c.id}
                  onClick={() => handleConcessionSelect(c.id)}
                  className="w-full text-left px-4 py-3 rounded-lg border border-gray-200 hover:border-[#132238] hover:bg-gray-50 transition-colors"
                >
                  <div className="font-medium text-sm" style={{ color: "#132238" }}>{c.label}</div>
                  <div className="text-xs text-gray-400">{c.district} · {c.brands.join(", ")}</div>
                </button>
              ))}
            </div>
            <button
              onClick={() => { setSelectedConcession(concessions[0]!.id); setStep("MEMBER"); }}
              className="mt-3 w-full text-xs text-gray-400 hover:text-gray-600 underline text-center"
            >
              Poste partagé (toutes concessions)
            </button>
          </>
        )}

        {/* Étape 2 : Collaborateur */}
        {step === "MEMBER" && (
          <>
            <button onClick={() => setStep("CONCESSION")} className="flex items-center gap-1 text-sm mb-4" style={{ color: "#E94E77" }}>
              ← Retour
            </button>
            <h2 className="text-lg font-semibold mb-4" style={{ color: "#132238" }}>Qui êtes-vous ?</h2>
            <div className="space-y-2">
              {membersForConcession.map((m) => (
                <button
                  key={m.id}
                  onClick={() => handleMemberSelect(m)}
                  className="w-full text-left px-4 py-3 rounded-lg border border-gray-200 hover:border-[#132238] hover:bg-gray-50 transition-colors flex items-center gap-3"
                >
                  <div className="w-8 h-8 rounded-full flex items-center justify-center text-white text-sm font-bold flex-shrink-0" style={{ background: "#132238" }}>
                    {initials(m.displayName)}
                  </div>
                  <div>
                    <div className="font-medium text-sm" style={{ color: "#132238" }}>
                      {m.displayName}
                    </div>
                    <div className="text-xs text-gray-400">{m.role}</div>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}

        {/* Étape 3 : PIN */}
        {step === "PIN" && selectedMember && (
          <>
            <div className="flex items-center justify-between mb-4">
              <button onClick={() => { setStep("MEMBER"); setPin(""); }} className="flex items-center gap-1 text-sm" style={{ color: "#E94E77" }}>
                ← Retour
              </button>
              <span className="text-xs font-mono px-2 py-1 rounded-full bg-gray-100 text-gray-500">
                {elapsed}s
              </span>
            </div>
            <div className="text-center mb-6">
              <div className="w-12 h-12 rounded-full mx-auto mb-2 flex items-center justify-center text-white font-bold" style={{ background: "#132238" }}>
                {initials(selectedMember.displayName)}
              </div>
              <p className="font-semibold text-sm" style={{ color: "#132238" }}>
                {selectedMember.displayName}
              </p>
              <p className="text-xs text-gray-400">Créez votre code PIN à 4 chiffres</p>
            </div>

            {/* Points PIN */}
            <div className="flex justify-center gap-3 mb-6">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="w-4 h-4 rounded-full border-2 transition-colors"
                  style={{ borderColor: "#132238", background: i < pin.length ? "#132238" : "transparent" }}
                />
              ))}
            </div>

            {error && <p className="text-xs text-center mb-3" style={{ color: "#E94E77" }}>{error}</p>}

            {/* Pavé numérique */}
            <div className="grid grid-cols-3 gap-2">
              {["1","2","3","4","5","6","7","8","9","","0","⌫"].map((d, i) => (
                <button
                  key={i}
                  onClick={() => d === "⌫" ? handlePinBack() : d !== "" ? handlePinDigit(d) : undefined}
                  disabled={d === ""}
                  className="h-12 rounded-lg text-lg font-semibold transition-colors disabled:invisible"
                  style={{
                    background: d === "⌫" ? "#FFF0F3" : "#F4F5F7",
                    color: d === "⌫" ? "#E94E77" : "#132238",
                  }}
                >
                  {d}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

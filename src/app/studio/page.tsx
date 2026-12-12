"use client";

import { useState } from "react";
import Link from "next/link";
import { PLAQUE_PACA_DETOX, ONBOARDING_JUNIOR } from "@/presets";

const PRESETS = [PLAQUE_PACA_DETOX, ONBOARDING_JUNIOR];
const CSM_PASSCODE = process.env.NEXT_PUBLIC_CSM_DEV_PASSCODE ?? "csm2026";

export default function StudioPage() {
  const [input, setInput] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [error, setError] = useState(false);

  if (!unlocked) {
    return (
      <main
        className="min-h-screen flex items-center justify-center"
        style={{ background: "#F4F5F7" }}
      >
        <div
          className="bg-white rounded-2xl shadow-lg p-8 w-full max-w-sm"
          style={{ border: "1px solid #E5E7EB" }}
        >
          <div className="text-center mb-6">
            <div className="text-2xl font-bold mb-1" style={{ color: "#132238" }}>
              upyourleads <span className="text-sm font-semibold px-2 py-0.5 rounded-full text-white" style={{ background: "#1496B7" }}>Studio</span>
            </div>
            <div className="text-xs text-gray-500">Accès réservé aux Customer Success Managers</div>
          </div>
          <div className="flex flex-col gap-3">
            <input
              type="password"
              placeholder="Code d'accès CSM"
              value={input}
              onChange={(e) => { setInput(e.target.value); setError(false); }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  if (input === CSM_PASSCODE) setUnlocked(true);
                  else setError(true);
                }
              }}
              className="w-full px-4 py-2.5 rounded-lg border text-sm"
              style={{ borderColor: error ? "#E94E77" : "#E5E7EB" }}
              autoFocus
            />
            {error && (
              <p className="text-xs text-center" style={{ color: "#E94E77" }}>Code incorrect</p>
            )}
            <button
              onClick={() => {
                if (input === CSM_PASSCODE) setUnlocked(true);
                else setError(true);
              }}
              className="w-full py-2.5 rounded-lg text-sm font-semibold text-white transition-opacity hover:opacity-90"
              style={{ background: "#132238" }}
            >
              Accéder au Studio
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen p-8" style={{ background: "#F4F5F7" }}>
      <div className="max-w-2xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-2xl font-bold" style={{ color: "#132238" }}>upyourleads</span>
              <span className="text-sm font-semibold px-2 py-0.5 rounded-full text-white" style={{ background: "#1496B7" }}>Studio CSM</span>
            </div>
            <p className="text-xs text-gray-500">Paramétrage des cohortes de formation</p>
          </div>
          <button
            onClick={() => setUnlocked(false)}
            className="text-xs text-gray-400 hover:text-gray-600"
          >
            Déconnexion
          </button>
        </div>

        {/* Liste des presets */}
        <div className="flex flex-col gap-4">
          {PRESETS.map((p) => (
            <div
              key={p.id}
              className="bg-white rounded-xl border p-5"
              style={{ borderColor: "#E5E7EB" }}
            >
              <div className="flex items-start justify-between mb-3">
                <div>
                  <div className="font-semibold text-sm mb-0.5" style={{ color: "#132238" }}>{p.label}</div>
                  <div className="text-xs text-gray-500">{p.description}</div>
                </div>
                <span
                  className="text-[10px] font-semibold px-2 py-0.5 rounded-full text-white ml-3 flex-shrink-0"
                  style={{ background: p.mode === "DETOX_SENIOR" ? "#9B7EDE" : "#1496B7" }}
                >
                  {p.mode === "DETOX_SENIOR" ? "Detox Senior" : "Onboarding Junior"}
                </span>
              </div>
              <div className="flex gap-4 text-[10px] text-gray-400 mb-4">
                <span>{p.config.concessions.length} concession(s)</span>
                <span>·</span>
                <span>{p.config.team.length} membre(s)</span>
                <span>·</span>
                <span>{p.initialLeads.length} lead(s) initial</span>
                <span>·</span>
                <span>{p.config.infomediaries.length} infomédiaire(s)</span>
              </div>
              <div className="flex gap-2">
                <Link
                  href={`/studio/${p.id}`}
                  className="text-xs px-3 py-1.5 rounded-lg font-semibold text-white transition-opacity hover:opacity-90"
                  style={{ background: "#132238" }}
                >
                  Paramétrer
                </Link>
                <Link
                  href={`/studio/${p.id}/live`}
                  className="text-xs px-3 py-1.5 rounded-lg font-semibold transition-opacity hover:opacity-90"
                  style={{ background: "#1496B7", color: "white" }}
                >
                  Live Monitor
                </Link>
                <Link
                  href={`/play/${p.id}`}
                  className="text-xs px-3 py-1.5 rounded-lg font-semibold transition-opacity hover:opacity-90"
                  style={{ background: "#F4F5F7", color: "#4B5563" }}
                >
                  Ouvrir le jeu →
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>
    </main>
  );
}

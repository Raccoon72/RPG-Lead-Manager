"use client";

import { use, useMemo } from "react";
import Link from "next/link";
import { PLAQUE_PACA_DETOX, ONBOARDING_JUNIOR } from "@/presets";
import type { ScenarioPreset } from "@/schemas/scenario-preset";

const REGISTRY: Record<string, ScenarioPreset> = {
  "plaque-paca-detox": PLAQUE_PACA_DETOX,
  "onboarding-junior": ONBOARDING_JUNIOR,
};

const ROLE_COLORS: Record<string, string> = {
  VENDEUR: "#132238",
  ESELLER: "#1496B7",
  CHEF_DES_VENTES: "#9B7EDE",
  DIRECTEUR: "#E94E77",
};

export default function LiveMonitorPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const preset = useMemo(() => REGISTRY[slug] ?? null, [slug]);

  if (!preset) {
    return (
      <main className="min-h-screen flex items-center justify-center" style={{ background: "#F4F5F7" }}>
        <div className="text-center">
          <div className="font-semibold text-sm text-gray-700">Cohorte introuvable : {slug}</div>
          <Link href="/studio" className="text-xs text-blue-500 mt-2 block">← Retour au Studio</Link>
        </div>
      </main>
    );
  }

  const { team, concessions } = preset.config;

  return (
    <main className="min-h-screen" style={{ background: "#0F1B2D" }}>
      {/* Header */}
      <div
        className="flex items-center justify-between px-6 py-3 border-b"
        style={{ background: "#132238", borderColor: "#1e3a5f" }}
      >
        <div className="flex items-center gap-3">
          <Link href={`/studio/${slug}`} className="text-white/60 hover:text-white text-xs">← Paramétrage</Link>
          <span className="text-white/30">/</span>
          <span className="text-white font-semibold text-sm">Live Onboarding Monitor</span>
          <span className="text-[10px] text-white/60">{preset.label}</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full animate-pulse" style={{ background: "#58C496" }} />
          <span className="text-xs text-white/60">En direct</span>
        </div>
      </div>

      <div className="p-6">
        {/* Stats globales */}
        <div className="grid grid-cols-4 gap-4 mb-6">
          {[
            { label: "Participants", value: team.length, color: "#1496B7" },
            { label: "Concessions", value: concessions.length, color: "#9B7EDE" },
            { label: "Leads initial", value: preset.initialLeads.length, color: "#58C496" },
            { label: "Infomédiaires", value: preset.config.infomediaries.length, color: "#E94E77" },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-xl p-4"
              style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}
            >
              <div className="text-xs text-white/50 mb-1">{stat.label}</div>
              <div className="text-2xl font-bold" style={{ color: stat.color }}>{stat.value}</div>
            </div>
          ))}
        </div>

        {/* Tableau des participants */}
        <div className="mb-6">
          <h2 className="text-sm font-semibold text-white/80 mb-3">Participants</h2>
          <div
            className="rounded-xl overflow-hidden"
            style={{ border: "1px solid rgba(255,255,255,0.1)" }}
          >
            <table className="w-full">
              <thead style={{ background: "rgba(255,255,255,0.08)" }}>
                <tr>
                  {["Nom", "Rôle", "Concession(s)", "Statut"].map((h) => (
                    <th key={h} className="text-left text-[10px] font-semibold text-white/50 px-4 py-2.5">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {team.map((m, i) => {
                  const memberConcessions = m.concessionIds.map(
                    (id) => concessions.find((c) => c.id === id)?.label ?? id,
                  );
                  return (
                    <tr
                      key={m.id}
                      style={{
                        borderTop: i === 0 ? "none" : "1px solid rgba(255,255,255,0.05)",
                      }}
                    >
                      <td className="px-4 py-2.5 text-sm font-medium text-white">{m.displayName}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className="text-[9px] px-1.5 py-0.5 rounded font-semibold text-white"
                          style={{ background: ROLE_COLORS[m.role] ?? "#9CA3AF" }}
                        >
                          {m.role}
                        </span>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-white/60">{memberConcessions.join(", ")}</td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <div
                            className="w-1.5 h-1.5 rounded-full"
                            style={{ background: "#9CA3AF" }}
                          />
                          <span className="text-[10px] text-white/40">En attente</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* QR Code invitation (placeholder) */}
        <div
          className="rounded-xl p-6 flex items-center gap-6"
          style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}
        >
          <div
            className="w-24 h-24 rounded-xl flex items-center justify-center text-5xl"
            style={{ background: "rgba(255,255,255,0.1)" }}
          >
            QR
          </div>
          <div>
            <div className="text-white font-semibold text-sm mb-1">Code d&apos;accès QR</div>
            <div className="text-white/50 text-xs mb-3">
              Partagez ce lien ou ce QR avec les participants :
            </div>
            <div
              className="text-sm font-mono px-3 py-1.5 rounded-lg"
              style={{ background: "rgba(255,255,255,0.1)", color: "#1496B7" }}
            >
              /play/{slug}
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

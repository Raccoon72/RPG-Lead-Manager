"use client";

import { useState } from "react";
import Link from "next/link";
import { PLAQUE_PACA_DETOX, ONBOARDING_JUNIOR } from "@/presets";
import type { ScenarioPreset } from "@/schemas/scenario-preset";

const REGISTRY: Record<string, ScenarioPreset> = {
  "plaque-paca-detox": PLAQUE_PACA_DETOX,
  "onboarding-junior": ONBOARDING_JUNIOR,
};

const CSM_PASSCODE = process.env.NEXT_PUBLIC_CSM_DEV_PASSCODE ?? "csm2026";

/* -------------------------------------------------------------------------- */
/* Méta-Dashboard CSM                                                         */
/* -------------------------------------------------------------------------- */

function StatCard({ label, value, sub, color }: { label: string; value: string | number; sub?: string; color?: string }) {
  return (
    <div className="bg-white rounded-xl border p-5" style={{ borderColor: "#E5E7EB" }}>
      <div className="text-xs text-gray-400 mb-1">{label}</div>
      <div className="text-2xl font-bold" style={{ color: color ?? "#132238" }}>{value}</div>
      {sub && <div className="text-[10px] text-gray-400 mt-0.5">{sub}</div>}
    </div>
  );
}

export default function AdminInsightsPage() {
  const [input, setInput] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [error, setError] = useState(false);

  if (!unlocked) {
    return (
      <main className="min-h-screen flex items-center justify-center" style={{ background: "#0F1B2D" }}>
        <div
          className="rounded-2xl p-8 w-full max-w-sm"
          style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}
        >
          <div className="text-center mb-6">
            <div className="text-xl font-bold text-white mb-1">upyourleads Admin</div>
            <div className="text-xs text-white/50">Méta-Dashboard CSM</div>
          </div>
          <div className="flex flex-col gap-3">
            <input
              type="password"
              placeholder="Code CSM"
              value={input}
              onChange={(e) => { setInput(e.target.value); setError(false); }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  if (input === CSM_PASSCODE) setUnlocked(true);
                  else setError(true);
                }
              }}
              className="w-full px-4 py-2.5 rounded-lg text-sm text-white"
              style={{ background: "rgba(255,255,255,0.08)", border: `1px solid ${error ? "#E94E77" : "rgba(255,255,255,0.15)"}` }}
              autoFocus
            />
            {error && <p className="text-xs text-center text-red-400">Code incorrect</p>}
            <button
              onClick={() => {
                if (input === CSM_PASSCODE) setUnlocked(true);
                else setError(true);
              }}
              className="w-full py-2.5 rounded-lg text-sm font-semibold text-white"
              style={{ background: "#1496B7" }}
            >
              Accéder
            </button>
          </div>
        </div>
      </main>
    );
  }

  const presets = Object.values(REGISTRY);
  const totalTeam = presets.reduce((a, p) => a + p.config.team.length, 0);
  const totalConcessions = presets.reduce((a, p) => a + p.config.concessions.length, 0);
  const totalLeads = presets.reduce((a, p) => a + p.initialLeads.length, 0);
  const totalInfomediaries = presets.reduce((a, p) => a + p.config.infomediaries.length, 0);

  return (
    <main className="min-h-screen" style={{ background: "#0F1B2D" }}>
      {/* Header */}
      <div
        className="flex items-center justify-between px-6 py-4 border-b"
        style={{ background: "#132238", borderColor: "#1e3a5f" }}
      >
        <div className="flex items-center gap-3">
          <span className="text-white font-bold text-sm">upyourleads Admin</span>
          <span
            className="text-[10px] font-semibold px-2 py-0.5 rounded-full text-white"
            style={{ background: "#1496B7" }}
          >
            Méta-Dashboard CSM
          </span>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/studio" className="text-xs text-white/60 hover:text-white">Studio</Link>
          <button onClick={() => setUnlocked(false)} className="text-xs text-white/40 hover:text-white/60">
            Déconnexion
          </button>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-6 py-6">

        {/* KPIs globaux */}
        <div className="grid grid-cols-4 gap-3 mb-6">
          <StatCard label="Cohortes actives" value={presets.length} color="#58C496" />
          <StatCard label="Participants" value={totalTeam} color="#1496B7" sub="tous presets" />
          <StatCard label="Concessions simulées" value={totalConcessions} color="#9B7EDE" />
          <StatCard label="Leads initiaux" value={totalLeads} color="#E94E77" />
        </div>

        {/* Vue par cohorte */}
        <div className="mb-6">
          <h2 className="text-sm font-semibold text-white/70 mb-3">Cohortes</h2>
          <div className="space-y-3">
            {presets.map((p) => {
              const bots = p.config.team.filter((m) => m.bot !== null).length;
              const sviCount = p.config.svi.length;
              const emilyCount = p.config.concessions.filter((c) => c.emily.enabled).length;
              return (
                <div
                  key={p.id}
                  className="rounded-xl p-5"
                  style={{ background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)" }}
                >
                  <div className="flex items-start justify-between mb-3">
                    <div>
                      <div className="font-semibold text-sm text-white">{p.label}</div>
                      <div className="text-xs text-white/50 mt-0.5">{p.description}</div>
                    </div>
                    <div className="flex gap-1.5">
                      <span
                        className="text-[9px] font-semibold px-2 py-0.5 rounded-full text-white"
                        style={{ background: p.mode === "DETOX_SENIOR" ? "#9B7EDE" : "#1496B7" }}
                      >
                        {p.mode === "DETOX_SENIOR" ? "Detox" : "Onboarding"}
                      </span>
                      <span className="text-[9px] font-semibold px-2 py-0.5 rounded-full bg-green-500/20 text-green-400">
                        LIVE
                      </span>
                    </div>
                  </div>
                  <div className="grid grid-cols-5 gap-3 text-center mb-3">
                    {[
                      { label: "Membres", v: p.config.team.length },
                      { label: "Bots IA", v: bots },
                      { label: "Concessions", v: p.config.concessions.length },
                      { label: "SVI", v: sviCount },
                      { label: "E-MILY", v: emilyCount },
                    ].map(({ label, v }) => (
                      <div key={label} className="rounded-lg p-2" style={{ background: "rgba(255,255,255,0.05)" }}>
                        <div className="text-[10px] text-white/40">{label}</div>
                        <div className="text-sm font-bold text-white/80">{v}</div>
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <Link
                      href={`/studio/${p.id}`}
                      className="text-[10px] px-2.5 py-1 rounded-lg font-semibold text-white/70 hover:text-white transition-colors"
                      style={{ background: "rgba(255,255,255,0.08)" }}
                    >
                      Paramétrer
                    </Link>
                    <Link
                      href={`/studio/${p.id}/live`}
                      className="text-[10px] px-2.5 py-1 rounded-lg font-semibold"
                      style={{ background: "#1496B7", color: "white" }}
                    >
                      Live Monitor
                    </Link>
                    <Link
                      href={`/report/${p.id}`}
                      className="text-[10px] px-2.5 py-1 rounded-lg font-semibold"
                      style={{ background: "#9B7EDE", color: "white" }}
                    >
                      Rapport Direction
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Benchmark infomédiaires */}
        <div>
          <h2 className="text-sm font-semibold text-white/70 mb-3">Benchmark infomédiaires</h2>
          <div
            className="rounded-xl overflow-hidden"
            style={{ border: "1px solid rgba(255,255,255,0.1)" }}
          >
            <table className="w-full text-xs">
              <thead style={{ background: "rgba(255,255,255,0.08)" }}>
                <tr>
                  {["Infomédiaire", "Type", "Poids trafic", "SVI", "Cohortes"].map((h) => (
                    <th key={h} className="text-left text-[10px] font-semibold text-white/40 px-4 py-2.5">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {presets.flatMap((p) =>
                  p.config.infomediaries.map((info) => {
                    const svi = p.config.svi.find((s) => s.infomediaryIds.includes(info.id));
                    return (
                      <tr
                        key={`${p.id}-${info.id}`}
                        className="border-t"
                        style={{ borderColor: "rgba(255,255,255,0.05)" }}
                      >
                        <td className="px-4 py-2 text-white/80 font-medium">{info.label}</td>
                        <td className="px-4 py-2 text-white/40">{info.type}</td>
                        <td className="px-4 py-2 text-white/60">{info.trafficWeight}</td>
                        <td className="px-4 py-2">
                          {svi ? (
                            <span className="text-[9px] px-1.5 py-0.5 rounded font-semibold" style={{ background: "#7C3AED20", color: "#A78BFA" }}>
                              {svi.phoneNumber}
                            </span>
                          ) : (
                            <span className="text-white/20">—</span>
                          )}
                        </td>
                        <td className="px-4 py-2 text-white/40">{p.label}</td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Total infomédiaires */}
        <div className="mt-3 text-[10px] text-white/30 text-center">
          {totalInfomediaries} infomédiaire(s) au total · {presets.length} cohorte(s) · Base : {new Date().toLocaleDateString("fr-FR")}
        </div>
      </div>
    </main>
  );
}

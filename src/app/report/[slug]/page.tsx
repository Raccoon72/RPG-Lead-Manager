"use client";

import { use, useState } from "react";
import Link from "next/link";
import { PLAQUE_PACA_DETOX, ONBOARDING_JUNIOR } from "@/presets";
import type { ScenarioPreset } from "@/schemas/scenario-preset";
import { useGameStore } from "@/store/game-store";
import {
  computePlayerMetrics,
  salesSkillScore,
  toolMasteryScore,
  quadrantOf,
  coachingAxes,
  computeRoi,
  type Quadrant,
} from "@/engine/executive-insights";

const REGISTRY: Record<string, ScenarioPreset> = {
  "plaque-paca-detox": PLAQUE_PACA_DETOX,
  "onboarding-junior": ONBOARDING_JUNIOR,
};

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const QUADRANT_LABELS: Record<Quadrant, { label: string; color: string; bg: string }> = {
  CHAMPION: { label: "Champion", color: "#15803D", bg: "#F0FDF4" },
  VENDEUR_A_OUTILLER: { label: "Vendeur à outiller", color: "#B45309", bg: "#FFFBEB" },
  OUTIL_SANS_VENTE: { label: "Outil sans vente", color: "#1E40AF", bg: "#EFF6FF" },
  PRIORITE_COACHING: { label: "Priorité coaching", color: "#B91C1C", bg: "#FEF2F2" },
};

function ScoreBar({ value, color }: { value: number; color: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 bg-gray-100 rounded-full h-2">
        <div className="h-2 rounded-full transition-all" style={{ background: color, width: `${value}%` }} />
      </div>
      <span className="text-sm font-bold w-8 text-right" style={{ color }}>{value}</span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Page Rapport Direction                                                     */
/* -------------------------------------------------------------------------- */

export default function ReportPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const preset = REGISTRY[slug] ?? null;
  const [input, setInput] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  const [error, setError] = useState(false);

  const session = useGameStore((s) => s.session);
  const gameState = useGameStore((s) => s.gameState);

  if (!preset) {
    return (
      <main className="min-h-screen flex items-center justify-center" style={{ background: "#F4F5F7" }}>
        <div className="text-center">
          <div className="text-sm text-gray-500 mb-4">Cohorte introuvable : {slug}</div>
          <Link href="/" className="text-sm font-semibold" style={{ color: "#E94E77" }}>← Accueil</Link>
        </div>
      </main>
    );
  }

  /* Auth direction */
  if (!unlocked) {
    return (
      <main className="min-h-screen flex items-center justify-center print:hidden" style={{ background: "#F4F5F7" }}>
        <div className="bg-white rounded-2xl shadow-lg p-8 w-full max-w-sm border" style={{ borderColor: "#E5E7EB" }}>
          <div className="text-center mb-6">
            <div className="text-xl font-bold mb-1" style={{ color: "#132238" }}>
              Rapport Exécutif
            </div>
            <div className="text-xs text-gray-500">{preset.label}</div>
          </div>
          <div className="flex flex-col gap-3">
            <input
              type="password"
              placeholder="Code Direction"
              value={input}
              onChange={(e) => { setInput(e.target.value); setError(false); }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  if (input === preset.config.report.executivePasscode) setUnlocked(true);
                  else setError(true);
                }
              }}
              className="w-full px-4 py-2.5 rounded-lg border text-sm"
              style={{ borderColor: error ? "#E94E77" : "#E5E7EB" }}
              autoFocus
            />
            {error && <p className="text-xs text-center" style={{ color: "#E94E77" }}>Code incorrect</p>}
            <button
              onClick={() => {
                if (input === preset.config.report.executivePasscode) setUnlocked(true);
                else setError(true);
              }}
              className="w-full py-2.5 rounded-lg text-sm font-semibold text-white"
              style={{ background: "#132238" }}
            >
              Accéder au rapport
            </button>
          </div>
        </div>
      </main>
    );
  }

  /* Données de session courante (fallback localStorage) */
  const hasSession = session?.slug === slug && gameState !== null;
  const leads = gameState?.leads ?? [];
  const appointments = leads.filter((l) => l.appointments.length > 0).length;
  const evaporations = leads.filter((l) => l.pedestrian.lane === "EVAPORATED").length;
  const sufferings = leads.filter((l) => l.suffering.active).length;

  /* ROI simulé depuis la session courante */
  const roi = computeRoi([], preset.config.roi);
  const roiFromSession = {
    appointments,
    projectedSales: Math.round(appointments * preset.config.roi.appointmentToSaleRate),
    leadMarginEur: Math.round(appointments * preset.config.roi.appointmentToSaleRate * preset.config.roi.averageMarginPerSaleEur),
    evaporations,
    lostMarginEur: Math.round(evaporations * preset.config.roi.appointmentToSaleRate * preset.config.roi.averageMarginPerSaleEur * 0.3),
    stockSavingsEur: gameState?.vehicles.filter((v) => v.destockingPriority).length ?? 0 * 12,
    netImpactEur: 0,
  };
  roiFromSession.netImpactEur = roiFromSession.leadMarginEur - roiFromSession.lostMarginEur + roiFromSession.stockSavingsEur;
  void roi;

  /* Métriques joueur simulées */
  const simMetrics = computePlayerMetrics("player", [], {});
  simMetrics.leadsOpened = leads.filter((l) => l.firstHandledAt !== null).length;
  simMetrics.callbacks = leads.reduce((a, l) => a + l.callbacks.length, 0);
  simMetrics.appointments = appointments;
  simMetrics.evaporations = evaporations;
  simMetrics.sessions = 1;
  const sales = salesSkillScore(simMetrics);
  const tool = toolMasteryScore(simMetrics);
  const quadrant = quadrantOf(sales, tool);
  const qInfo = QUADRANT_LABELS[quadrant];
  const axes = coachingAxes(simMetrics);

  const member = hasSession && session ? preset.config.team.find((m) => m.id === session.memberId) : null;
  const concession = hasSession && session ? preset.config.concessions.find((c) => c.id === session.concessionId) : null;

  return (
    <main className="min-h-screen" style={{ background: "#F4F5F7" }}>
      {/* Header (masqué à l'impression) */}
      <div className="bg-white border-b print:hidden" style={{ borderColor: "#E5E7EB" }}>
        <div className="max-w-3xl mx-auto px-6 py-4 flex items-center justify-between">
          <div>
            <div className="font-bold text-sm" style={{ color: "#132238" }}>Rapport Exécutif — {preset.label}</div>
            {member && <div className="text-xs text-gray-400">{member.displayName} · {concession?.label}</div>}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="text-xs px-3 py-1.5 rounded-lg font-semibold text-white"
              style={{ background: "#132238" }}
            >
              Exporter PDF
            </button>
            <button onClick={() => setUnlocked(false)} className="text-xs text-gray-400 hover:text-gray-600">
              Déconnexion
            </button>
          </div>
        </div>
      </div>

      {/* Contenu imprimable */}
      <div className="max-w-3xl mx-auto px-6 py-6 print:px-0 print:py-0">

        {/* En-tête rapport */}
        <div className="bg-white rounded-xl border p-6 mb-4 print:rounded-none print:border-0" style={{ borderColor: "#E5E7EB" }}>
          <div className="flex items-start justify-between">
            <div>
              <div className="text-xs text-gray-400 mb-1">upyourleads · Rapport Direction</div>
              <div className="text-xl font-bold mb-0.5" style={{ color: "#132238" }}>{preset.label}</div>
              <div className="text-sm text-gray-500">{preset.description}</div>
            </div>
            {!hasSession && (
              <span className="text-[10px] font-semibold px-2 py-1 rounded bg-yellow-50 text-yellow-700">
                Données de démo
              </span>
            )}
          </div>
        </div>

        {/* KPIs ROI */}
        <div className="grid grid-cols-2 gap-3 mb-4">
          {[
            { label: "RDV planifiés", value: roiFromSession.appointments, color: "#5D9CEC", suffix: "" },
            { label: "Ventes projetées", value: roiFromSession.projectedSales, color: "#58C496", suffix: "" },
            { label: "Marge générée", value: roiFromSession.leadMarginEur, color: "#1496B7", suffix: " €" },
            { label: "Marge perdue (évaporations)", value: roiFromSession.lostMarginEur, color: "#E94E77", suffix: " €" },
          ].map(({ label, value, color, suffix }) => (
            <div key={label} className="bg-white rounded-xl border p-5" style={{ borderColor: "#E5E7EB" }}>
              <div className="text-xs text-gray-400 mb-1">{label}</div>
              <div className="text-2xl font-bold" style={{ color }}>
                {value.toLocaleString("fr-FR")}{suffix}
              </div>
            </div>
          ))}
        </div>

        {/* Impact net */}
        <div
          className="bg-white rounded-xl border p-5 mb-4 flex items-center justify-between"
          style={{ borderColor: "#E5E7EB" }}
        >
          <div>
            <div className="text-xs text-gray-400 mb-1">Impact net simulé</div>
            <div
              className="text-3xl font-bold"
              style={{ color: roiFromSession.netImpactEur >= 0 ? "#58C496" : "#E94E77" }}
            >
              {roiFromSession.netImpactEur >= 0 ? "+" : ""}
              {roiFromSession.netImpactEur.toLocaleString("fr-FR")} €
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-gray-400">{evaporations} évaporation(s)</div>
            <div className="text-xs text-gray-400">{sufferings} lead(s) en souffrance</div>
          </div>
        </div>

        {/* Matrice 2×2 */}
        <div className="bg-white rounded-xl border p-5 mb-4" style={{ borderColor: "#E5E7EB" }}>
          <div className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-4">
            Matrice Vente × Outil
          </div>
          <div className="grid grid-cols-2 gap-3 mb-4">
            <div>
              <div className="text-xs text-gray-500 mb-1.5">Savoir-Faire Digital (vente)</div>
              <ScoreBar value={sales} color="#E94E77" />
            </div>
            <div>
              <div className="text-xs text-gray-500 mb-1.5">Maîtrise Upyourleads (outil)</div>
              <ScoreBar value={tool} color="#1496B7" />
            </div>
          </div>
          <div
            className="rounded-lg px-4 py-3 inline-flex items-center gap-2"
            style={{ background: qInfo.bg }}
          >
            <span className="text-sm font-bold" style={{ color: qInfo.color }}>{qInfo.label}</span>
          </div>
        </div>

        {/* Axes de coaching */}
        {axes.length > 0 && (
          <div className="bg-white rounded-xl border p-5 mb-4" style={{ borderColor: "#E5E7EB" }}>
            <div className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-3">
              Axes de coaching prioritaires
            </div>
            <div className="space-y-3">
              {axes.slice(0, 3).map((axis, i) => (
                <div key={axis.skill} className="flex items-start gap-3">
                  <span
                    className="w-5 h-5 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
                    style={{ background: i === 0 ? "#E94E77" : "#9B7EDE" }}
                  >
                    {i + 1}
                  </span>
                  <div>
                    <div className="text-sm font-semibold mb-0.5" style={{ color: "#132238" }}>{axis.skill}</div>
                    <div className="text-xs text-gray-500">{axis.evidence}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Score conformité */}
        <div className="bg-white rounded-xl border p-5 mb-4" style={{ borderColor: "#E5E7EB" }}>
          <div className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-3">
            Conformité donneurs d&apos;ordres par univers
          </div>
          <div className="space-y-2">
            {preset.config.orderGiverJourneys.map((j) => (
              <div key={j.univers} className="flex items-center gap-3">
                <span className="text-xs font-medium w-20 flex-shrink-0" style={{ color: "#132238" }}>
                  {j.univers === "VN" ? "Neuf" : j.univers === "VO" ? "Occasion" : j.univers}
                </span>
                <div className="flex-1 bg-gray-100 rounded-full h-1.5">
                  <div className="h-1.5 rounded-full" style={{ background: "#1496B7", width: "50%" }} />
                </div>
                <span className="text-xs text-gray-400 w-10 text-right">50 %</span>
              </div>
            ))}
            {preset.config.orderGiverJourneys.length === 0 && (
              <div className="text-xs text-gray-400">Aucun parcours donneur d&apos;ordres configuré</div>
            )}
          </div>
        </div>

        {/* Pied de page */}
        <div className="text-center text-[10px] text-gray-300 py-4">
          upyourleads RPG · Rapport généré le {new Date().toLocaleDateString("fr-FR")} · {preset.config.report.anonymizeExecutiveReport ? "Données anonymisées" : "Données nominatives"}
        </div>
      </div>
    </main>
  );
}

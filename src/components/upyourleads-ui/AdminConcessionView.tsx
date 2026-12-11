"use client";

import { useMemo, useState } from "react";
import { useGameStore, getPreset } from "@/store/game-store";
import type { Concession } from "@/schemas/upyourleads-config";
import type { Weekday } from "@/schemas/upyourleads-config";

const WEEKDAY_LABELS: Record<Weekday, string> = {
  MON: "Lun",
  TUE: "Mar",
  WED: "Mer",
  THU: "Jeu",
  FRI: "Ven",
  SAT: "Sam",
  SUN: "Dim",
};
const WEEKDAYS: Weekday[] = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

function ToggleBadge({ on, labelOn, labelOff }: { on: boolean; labelOn: string; labelOff: string }) {
  return (
    <span
      className="text-[10px] px-2 py-0.5 rounded-full font-semibold"
      style={{
        background: on ? "#1496B7" : "#F4F5F7",
        color: on ? "white" : "#6B7280",
      }}
    >
      {on ? labelOn : labelOff}
    </span>
  );
}

function ConcessionCard({ c }: { c: Concession }) {
  const [expanded, setExpanded] = useState(false);

  const emilyByUnivers = Object.entries(c.emily.perUnivers ?? {}) as [string, { hookPhrase: string; takeover: string }][];

  return (
    <div className="bg-white rounded-xl border overflow-hidden" style={{ borderColor: "#E5E7EB" }}>
      {/* En-tête concession */}
      <button
        className="w-full flex items-center justify-between px-4 py-3 text-left hover:bg-gray-50 transition-colors"
        onClick={() => setExpanded((x) => !x)}
      >
        <div>
          <div className="font-semibold text-sm" style={{ color: "#132238" }}>{c.label}</div>
          <div className="text-[10px] text-gray-500">{c.district} · {c.brands.join(", ")}</div>
        </div>
        <div className="flex items-center gap-2">
          <ToggleBadge on={c.pool.enabled} labelOn="Piscine ON" labelOff="Piscine OFF" />
          <ToggleBadge on={c.emily.enabled} labelOn="E-MILY ON" labelOff="E-MILY OFF" />
          <span className="text-gray-400 text-xs">{expanded ? "▲" : "▼"}</span>
        </div>
      </button>

      {expanded && (
        <div className="border-t px-4 py-3 space-y-4" style={{ borderColor: "#F3F4F6" }}>
          {/* Horaires */}
          <div>
            <div className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide mb-2">Horaires d&apos;ouverture</div>
            <div className="grid grid-cols-7 gap-1">
              {WEEKDAYS.map((day) => {
                const slots = c.openingHours[day];
                return (
                  <div key={day} className="text-center">
                    <div className="text-[9px] font-semibold text-gray-500 mb-0.5">{WEEKDAY_LABELS[day]}</div>
                    {slots && slots.length > 0 ? (
                      slots.map((s, i) => (
                        <div key={i} className="text-[8px] text-gray-700 leading-tight">
                          {s.open}–{s.close}
                        </div>
                      ))
                    ) : (
                      <div className="text-[8px] text-gray-300">Fermé</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Piscine */}
          <div>
            <div className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide mb-1">Piscine</div>
            <div className="flex items-center gap-2 text-xs text-gray-700">
              <ToggleBadge on={c.pool.enabled} labelOn="Activée" labelOff="Désactivée" />
              {c.pool.enabled && (
                <span className="text-[10px] text-gray-500">
                  {c.pool.showVehicleInfoOnUnassignedLeads
                    ? "Véhicule visible sur leads non affectés"
                    : "Véhicule masqué (anti-écrémage actif)"}
                </span>
              )}
            </div>
          </div>

          {/* E-MILY */}
          <div>
            <div className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide mb-1">E-MILY</div>
            {!c.emily.enabled ? (
              <span className="text-xs text-gray-400">Désactivé sur cette concession.</span>
            ) : (
              <div className="flex flex-col gap-1">
                {emilyByUnivers.length === 0 ? (
                  <span className="text-xs text-gray-400">Aucune configuration par univers.</span>
                ) : (
                  emilyByUnivers.map(([univers, setting]) => (
                    <div key={univers} className="flex items-start gap-3 text-xs">
                      <span className="font-medium text-[10px] w-24 flex-shrink-0" style={{ color: "#132238" }}>{univers}</span>
                      <span
                        className="text-[9px] px-1.5 py-0.5 rounded font-semibold text-white"
                        style={{ background: setting.takeover === "QUALIFICATION_COMPLETE" ? "#58C496" : setting.takeover === "PRISE_DE_MESSAGE" ? "#F59E0B" : "#9CA3AF" }}
                      >
                        {setting.takeover}
                      </span>
                      <span className="text-[10px] text-gray-500 italic truncate">&laquo;{setting.hookPhrase}&raquo;</span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Univers ouverts */}
          <div>
            <div className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide mb-1">Univers ouverts</div>
            <div className="flex flex-wrap gap-1">
              {c.openUnivers.map((u) => (
                <span key={u} className="text-[9px] px-1.5 py-0.5 rounded font-medium text-white" style={{ background: "#1496B7" }}>
                  {u}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function AdminConcessionView() {
  const session = useGameStore((s) => s.session);
  const preset = useMemo(() => (session ? getPreset(session.slug) : null), [session]);

  if (!preset) return null;

  const { concessions } = preset.config;

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="px-4 py-3 border-b flex-shrink-0" style={{ borderColor: "#E5E7EB" }}>
        <h2 className="font-semibold text-sm" style={{ color: "#132238" }}>Admin Concessions</h2>
        <p className="text-[10px] text-gray-500 mt-0.5">Configuration en lecture seule · Paramétrage via /studio</p>
      </div>
      <div className="flex-1 overflow-y-auto p-4 space-y-3">
        {concessions.map((c) => (
          <ConcessionCard key={c.id} c={c} />
        ))}
      </div>
    </div>
  );
}

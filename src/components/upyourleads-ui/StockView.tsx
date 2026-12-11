"use client";

import { useState, useMemo } from "react";
import { Flame } from "lucide-react";
import { useGameStore, getPreset } from "@/store/game-store";
import { stockPerformance, type StockFilter } from "@/engine/reporting-aggregator";
import type { SyntheticVehicle } from "@/engine/synthetic-stock-generator";
import type { Parc } from "@/schemas/common";

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function StatCard({ label, value, sub, warn }: { label: string; value: string | number; sub?: string; warn?: boolean }) {
  return (
    <div className="rounded-xl p-4" style={{ border: "1px solid #E5E7EB", background: "white" }}>
      <div className="text-xs text-gray-500 mb-1">{label}</div>
      <div className="text-xl font-bold" style={{ color: warn ? "#E94E77" : "#1496B7" }}>{value}</div>
      {sub && <div className="text-[10px] text-gray-400 mt-0.5">{sub}</div>}
    </div>
  );
}

const PARC_LABEL: Record<Parc, string> = { VN: "VN", VD: "VD", VO: "VO" };
const ENERGY_LABEL: Record<string, string> = {
  ESSENCE: "Essence",
  DIESEL: "Diesel",
  HYBRIDE: "Hybride",
  HYBRIDE_RECHARGEABLE: "PHEV",
  ELECTRIQUE: "Électrique",
  GPL: "GPL",
};

/* -------------------------------------------------------------------------- */
/* Composant                                                                  */
/* -------------------------------------------------------------------------- */

export default function StockView() {
  const session = useGameStore((s) => s.session);
  const gameState = useGameStore((s) => s.gameState);
  const markDestocking = useGameStore((s) => s.markDestocking);
  const preset = useMemo(() => (session ? getPreset(session.slug) : null), [session]);

  const [filterParc, setFilterParc] = useState<Parc | "TOUS">("TOUS");
  const [filterBrand, setFilterBrand] = useState<string>("TOUS");

  if (!gameState || !session || !preset) return null;

  const vehicles = gameState.vehicles;
  const config = preset.config;

  const availableBrands = useMemo(
    () => ["TOUS", ...Array.from(new Set(vehicles.map((v) => v.brand))).sort()],
    [vehicles],
  );

  const filter: StockFilter = {
    brands: filterBrand !== "TOUS" ? [filterBrand] : undefined,
    energies: undefined,
  };

  const { stats, rows, destockingCandidates } = useMemo(
    () => stockPerformance(vehicles, filter),
    [vehicles, filterBrand],
  );

  const displayRows = filterParc === "TOUS" ? rows : rows.filter((v) => v.parc === filterParc);

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b flex-shrink-0 flex items-center justify-between" style={{ borderColor: "#E5E7EB" }}>
        <h2 className="font-semibold text-sm" style={{ color: "#132238" }}>Performance des stocks</h2>
        {destockingCandidates > 0 && (
          <div className="text-xs font-semibold flex items-center gap-1" style={{ color: "#E94E77" }}>
            <Flame size={12} />
            {destockingCandidates} candidat{destockingCandidates > 1 ? "s" : ""} déstockage
          </div>
        )}
      </div>

      {/* Filtres */}
      <div className="flex gap-2 px-4 py-2 border-b flex-shrink-0 overflow-x-auto" style={{ borderColor: "#E5E7EB" }}>
        {/* Filtre parc */}
        <div className="flex gap-1 mr-3">
          {(["TOUS", "VN", "VD", "VO"] as (Parc | "TOUS")[]).map((p) => (
            <button
              key={p}
              onClick={() => setFilterParc(p)}
              className="text-[10px] px-2 py-1 rounded-full whitespace-nowrap"
              style={{
                background: filterParc === p ? "#132238" : "#F4F5F7",
                color: filterParc === p ? "white" : "#4B5563",
                fontWeight: filterParc === p ? "600" : "400",
              }}
            >
              {p}
            </button>
          ))}
        </div>
        {/* Filtre marque */}
        <select
          value={filterBrand}
          onChange={(e) => setFilterBrand(e.target.value)}
          className="text-[10px] px-2 py-1 rounded-lg border"
          style={{ borderColor: "#E5E7EB", color: "#4B5563", background: "white" }}
        >
          {availableBrands.map((b) => (
            <option key={b} value={b}>{b === "TOUS" ? "Toutes les marques" : b}</option>
          ))}
        </select>
      </div>

      <div className="flex-1 overflow-y-auto p-4">
        {/* Statistiques globales */}
        <div className="grid grid-cols-4 gap-3 mb-4">
          {stats.map((s) => (
            <StatCard
              key={s.label}
              label={s.label}
              value={`${s.pctWithoutLead} %`}
              sub={`${s.withoutLead} / ${s.total} sans lead`}
              warn={s.pctWithoutLead > 50}
            />
          ))}
          <StatCard
            label="Candidats déstockage (>180j)"
            value={destockingCandidates}
            sub="Sans lead associé"
            warn={destockingCandidates > 0}
          />
        </div>

        {/* Liste véhicules */}
        <div className="rounded-xl overflow-hidden" style={{ border: "1px solid #E5E7EB" }}>
          <table className="w-full">
            <thead style={{ background: "#F4F5F7" }}>
              <tr>
                <th className="text-left text-[10px] font-semibold text-gray-500 px-3 py-2">Véhicule</th>
                <th className="text-left text-[10px] font-semibold text-gray-500 px-3 py-2">Concession</th>
                <th className="text-right text-[10px] font-semibold text-gray-500 px-3 py-2">Jours stock</th>
                <th className="text-right text-[10px] font-semibold text-gray-500 px-3 py-2">Leads</th>
                <th className="text-right text-[10px] font-semibold text-gray-500 px-3 py-2">Prix €</th>
                <th className="text-center text-[10px] font-semibold text-gray-500 px-3 py-2">Action</th>
              </tr>
            </thead>
            <tbody>
              {displayRows.slice(0, 100).map((v: SyntheticVehicle, i: number) => {
                const isLong = v.daysInStock > 180;
                const isCandidate = isLong && v.associatedLeadsCount === 0;
                return (
                  <tr key={v.id} style={{ borderTop: i === 0 ? "none" : "1px solid #F3F4F6", background: v.destockingPriority ? "#FFF7ED" : "white" }}>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <div>
                          <div className="text-xs font-medium" style={{ color: "#132238" }}>
                            {v.brand} {v.model}
                          </div>
                          <div className="text-[9px] text-gray-400">
                            {PARC_LABEL[v.parc]} · {ENERGY_LABEL[v.energy] ?? v.energy} · {v.mileage.toLocaleString("fr-FR")} km
                          </div>
                        </div>
                        {v.isJustSoldTrap && (
                          <span className="text-[9px] px-1 py-0.5 rounded font-semibold text-white" style={{ background: "#F59E0B" }}>
                            Vendu ce matin
                          </span>
                        )}
                        {v.destockingPriority && (
                          <Flame size={12} color="#E94E77" />
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-xs text-gray-500">{v.location}</td>
                    <td className="px-3 py-2 text-right text-xs tabular-nums">
                      <span style={{ color: isLong ? "#E94E77" : isCandidate ? "#F59E0B" : "#132238", fontWeight: isLong ? "600" : "400" }}>
                        {v.daysInStock} j
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right text-xs tabular-nums">
                      <span style={{ color: v.associatedLeadsCount === 0 ? "#9CA3AF" : "#58C496" }}>
                        {v.associatedLeadsCount}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-right text-xs tabular-nums">
                      {v.priceEur.toLocaleString("fr-FR")} €
                    </td>
                    <td className="px-3 py-2 text-center">
                      {isCandidate && (
                        <button
                          onClick={() => markDestocking(v.id)}
                          className="text-[9px] px-2 py-1 rounded-lg font-semibold flex items-center gap-1 mx-auto transition-colors"
                          style={{
                            background: v.destockingPriority ? "#FEE2E2" : "#F4F5F7",
                            color: v.destockingPriority ? "#E94E77" : "#4B5563",
                          }}
                        >
                          <Flame size={10} />
                          {v.destockingPriority ? "Priorité active" : "Priorité déstockage"}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {displayRows.length > 100 && (
            <div className="text-center py-2 text-xs text-gray-400">
              Affichage limité à 100 véhicules sur {displayRows.length}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

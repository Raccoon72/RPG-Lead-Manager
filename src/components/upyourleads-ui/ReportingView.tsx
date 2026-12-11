"use client";

import { useState, useMemo } from "react";
import { useGameStore, getPreset } from "@/store/game-store";
import {
  performanceConcessions,
  performanceIndividuelle,
  sufferingByMember,
  takeoverDelays,
  sviTreatment,
  emilyTreatment,
  type LeadKpis,
  type ConcessionRow,
  type MemberRow,
  type SufferingRow,
} from "@/engine/reporting-aggregator";
import type { LeadTarget } from "@/engine/reporting-aggregator";

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function Kpi({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="rounded-xl p-4 flex flex-col gap-1" style={{ background: "white", border: "1px solid #E5E7EB" }}>
      <div className="text-xs text-gray-500">{label}</div>
      <div className="text-xl font-bold" style={{ color: "#1496B7" }}>{value}</div>
      {sub && <div className="text-[10px] text-gray-400">{sub}</div>}
    </div>
  );
}

function KpiRow({ kpis }: { kpis: LeadKpis }) {
  return (
    <div className="grid grid-cols-4 gap-3 mb-4">
      <Kpi label="Leads reçus" value={kpis.nbLeads} />
      <Kpi label="Taux de closing" value={`${kpis.closingRate} %`} sub={`${kpis.success} succès`} />
      <Kpi label="TPEC moyen" value={`${kpis.tpecMinutes} min`} />
      <Kpi label="Leads en souffrance" value={kpis.sufferingToDate} sub={`${kpis.sufferingRate} % du total`} />
    </div>
  );
}

function Badge({ children, color }: { children: React.ReactNode; color: string }) {
  return (
    <span className="text-[9px] px-1.5 py-0.5 rounded font-semibold text-white" style={{ background: color }}>
      {children}
    </span>
  );
}

function Th({ children }: { children: React.ReactNode }) {
  return <th className="text-left text-[10px] font-semibold text-gray-500 px-3 py-2 whitespace-nowrap">{children}</th>;
}

function Td({ children, right }: { children: React.ReactNode; right?: boolean }) {
  return <td className={`px-3 py-2 text-xs ${right ? "text-right tabular-nums" : ""}`}>{children}</td>;
}

/* -------------------------------------------------------------------------- */
/* Onglet 1 : Performance Concessions                                         */
/* -------------------------------------------------------------------------- */

function PerfConcessions({ rows, total }: { rows: ConcessionRow[]; total: LeadKpis }) {
  return (
    <div>
      <KpiRow kpis={total} />
      <div className="rounded-xl overflow-hidden" style={{ border: "1px solid #E5E7EB" }}>
        <table className="w-full">
          <thead style={{ background: "#F4F5F7" }}>
            <tr>
              <Th>Concession</Th>
              <Th>Leads</Th>
              <Th>Closing %</Th>
              <Th>TPEC (min)</Th>
              <Th>Souffrance</Th>
              <Th>Actifs</Th>
              <Th>Utilisation</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.concessionId} style={{ borderTop: i === 0 ? "none" : "1px solid #F3F4F6" }}>
                <Td><span className="font-medium" style={{ color: "#132238" }}>{r.label}</span></Td>
                <Td right>{r.nbLeads}</Td>
                <Td right>{r.closingRate} %</Td>
                <Td right>{r.tpecMinutes}</Td>
                <Td right>
                  <span style={{ color: r.sufferingToDate > 0 ? "#E94E77" : "#58C496" }}>
                    {r.sufferingToDate}
                  </span>
                </Td>
                <Td right>{r.activeToDate}</Td>
                <Td right>{r.utilisationRate} %</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Onglet 2 : Performance Individuelle                                        */
/* -------------------------------------------------------------------------- */

function PerfIndividuelle({ rows, total }: { rows: MemberRow[]; total: LeadKpis }) {
  return (
    <div>
      <KpiRow kpis={total} />
      <div className="rounded-xl overflow-hidden" style={{ border: "1px solid #E5E7EB" }}>
        <table className="w-full">
          <thead style={{ background: "#F4F5F7" }}>
            <tr>
              <Th>Collaborateur</Th>
              <Th>Profil</Th>
              <Th>Leads</Th>
              <Th>Closing %</Th>
              <Th>TPEC (min)</Th>
              <Th>Effort %</Th>
              <Th>Souffrance</Th>
              <Th>Actifs</Th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={r.memberId} style={{ borderTop: i === 0 ? "none" : "1px solid #F3F4F6" }}>
                <Td><span className="font-medium" style={{ color: "#132238" }}>{r.displayName}</span></Td>
                <Td>
                  <Badge color={r.profile === "ESELLER" ? "#1496B7" : "#9B7EDE"}>{r.profile}</Badge>
                </Td>
                <Td right>{r.nbLeads}</Td>
                <Td right>{r.closingRate} %</Td>
                <Td right>{r.tpecMinutes}</Td>
                <Td right>{r.utilisationRate} %</Td>
                <Td right>
                  <span style={{ color: r.sufferingToDate > 0 ? "#E94E77" : "#58C496" }}>
                    {r.sufferingToDate}
                  </span>
                </Td>
                <Td right>{r.activeToDate}</Td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Onglet 3 : Souffrance par membre                                           */
/* -------------------------------------------------------------------------- */

const SUFFERING_COLORS: Record<string, string> = {
  CLASSIQUE: "#E94E77",
  SVI: "#9B7EDE",
  SUR_RAPPEL: "#F59E0B",
  SUR_RDV: "#5D9CEC",
  PROPOSITION: "#1496B7",
};

function SufferanceView({ rows }: { rows: SufferingRow[] }) {
  return (
    <div className="rounded-xl overflow-hidden" style={{ border: "1px solid #E5E7EB" }}>
      <table className="w-full">
        <thead style={{ background: "#F4F5F7" }}>
          <tr>
            <Th>Collaborateur</Th>
            <Th>Affectés</Th>
            <Th>Classique</Th>
            <Th>SVI</Th>
            <Th>Sur rappel</Th>
            <Th>Sur RDV</Th>
            <Th>Proposition</Th>
            <Th>Total</Th>
            <Th>Taux %</Th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.memberId} style={{ borderTop: i === 0 ? "none" : "1px solid #F3F4F6" }}>
              <Td><span className="font-medium" style={{ color: "#132238" }}>{r.displayName}</span></Td>
              <Td right>{r.assignments}</Td>
              {(["CLASSIQUE", "SVI", "SUR_RAPPEL", "SUR_RDV", "PROPOSITION"] as const).map((t) => (
                <Td key={t} right>
                  {r.byType[t] > 0
                    ? <span className="font-semibold" style={{ color: SUFFERING_COLORS[t] }}>{r.byType[t]}</span>
                    : <span className="text-gray-300">0</span>}
                </Td>
              ))}
              <Td right><span className="font-bold" style={{ color: r.total > 0 ? "#E94E77" : "#58C496" }}>{r.total}</span></Td>
              <Td right>{r.rate} %</Td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Onglet 4 : Prise en charge                                                 */
/* -------------------------------------------------------------------------- */

function BucketBar({ pct, color }: { pct: number; color: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex-1 h-2 rounded-full bg-gray-100 overflow-hidden">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} />
      </div>
      <span className="text-xs tabular-nums w-10 text-right" style={{ color }}>{pct} %</span>
    </div>
  );
}

function TakeoverView({ calls, otherChannels }: { calls: ReturnType<typeof takeoverDelays>["calls"]; otherChannels: ReturnType<typeof takeoverDelays>["otherChannels"] }) {
  const sections = [
    { label: "Appels téléphoniques", data: calls },
    { label: "Autres canaux", data: otherChannels },
  ];
  return (
    <div className="grid grid-cols-2 gap-4">
      {sections.map(({ label, data }) => (
        <div key={label} className="rounded-xl p-4" style={{ border: "1px solid #E5E7EB", background: "white" }}>
          <div className="font-semibold text-sm mb-4" style={{ color: "#132238" }}>{label}</div>
          <div className="text-xs text-gray-500 mb-1">Total mesurés : {data.count}</div>
          <div className="space-y-3">
            <div>
              <div className="text-xs text-gray-500 mb-1">&lt; 30 min</div>
              <BucketBar pct={data.lt30} color="#58C496" />
            </div>
            <div>
              <div className="text-xs text-gray-500 mb-1">30 min – 1 h</div>
              <BucketBar pct={data.lt60} color="#F59E0B" />
            </div>
            <div>
              <div className="text-xs text-gray-500 mb-1">1 h – 2 h</div>
              <BucketBar pct={data.lt120} color="#FB923C" />
            </div>
            <div>
              <div className="text-xs text-gray-500 mb-1">+ de 2 h</div>
              <BucketBar pct={data.over120} color="#EF4444" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Onglet 5 : SVI & E-MILY                                                   */
/* -------------------------------------------------------------------------- */

function SviView({ svi, emily }: { svi: ReturnType<typeof sviTreatment>; emily: ReturnType<typeof emilyTreatment> }) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <div className="rounded-xl p-4" style={{ border: "1px solid #E5E7EB", background: "white" }}>
        <div className="font-semibold text-sm mb-4" style={{ color: "#9B7EDE" }}>SVI</div>
        <div className="space-y-3">
          <Kpi label="Leads SVI total" value={svi.total} />
          <Kpi label="Coordonnées masquées" value={svi.masked} sub={`dont ${svi.maskedInSuffering} en souffrance`} />
          <Kpi label="Coordonnées débloquées" value={svi.unlocked} sub={`Taux : ${svi.unlockRate} %`} />
        </div>
      </div>
      <div className="rounded-xl p-4" style={{ border: "1px solid #E5E7EB", background: "white" }}>
        <div className="font-semibold text-sm mb-4" style={{ color: "#1496B7" }}>E-MILY</div>
        <div className="space-y-3">
          <Kpi label="Leads créés par E-MILY" value={emily.total} />
          <Kpi label="Leads qualifiés" value={emily.qualified} />
          <Kpi label="Leads traités" value={emily.handled} sub={`Taux : ${emily.treatmentRate} %`} />
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Vue principale                                                              */
/* -------------------------------------------------------------------------- */

type TabKey = "PERF_CONCESSIONS" | "PERF_INDIVIDUELLE" | "SOUFFRANCE" | "PRISE_EN_CHARGE" | "SVI";

const TAB_LABELS: Record<TabKey, string> = {
  PERF_CONCESSIONS: "Concessions",
  PERF_INDIVIDUELLE: "Individuelle",
  SOUFFRANCE: "Souffrance",
  PRISE_EN_CHARGE: "Prise en charge",
  SVI: "SVI & E-MILY",
};

export default function ReportingView() {
  const session = useGameStore((s) => s.session);
  const gameState = useGameStore((s) => s.gameState);
  const [tab, setTab] = useState<TabKey>("PERF_CONCESSIONS");
  const [target, setTarget] = useState<LeadTarget>("ALL");

  const preset = useMemo(() => (session ? getPreset(session.slug) : null), [session]);
  if (!gameState || !session || !preset) return null;

  const leads = gameState.leads;
  const config = preset.config;
  const simMs = gameState.simMs;

  const filter = { target };

  const concessions = useMemo(() => performanceConcessions(leads, config, filter), [leads, config, target]);
  const individuals = useMemo(() => performanceIndividuelle(leads, config, filter), [leads, config, target]);
  const suffering = useMemo(() => sufferingByMember(leads, config, filter), [leads, config, target]);
  const takeover = useMemo(() => takeoverDelays(leads, simMs), [leads, simMs]);
  const svi = useMemo(() => sviTreatment(leads), [leads]);
  const emily = useMemo(() => emilyTreatment(leads), [leads]);

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b flex-shrink-0 flex items-center justify-between" style={{ borderColor: "#E5E7EB" }}>
        <h2 className="font-semibold text-sm" style={{ color: "#132238" }}>Reporting des leads</h2>
        {/* Switch cible */}
        <div className="flex gap-1">
          {(["ALL", "CONCESSION", "ESELLER"] as LeadTarget[]).map((t) => (
            <button
              key={t}
              onClick={() => setTarget(t)}
              className="text-[10px] px-2 py-1 rounded-full"
              style={{
                background: target === t ? "#1496B7" : "#F4F5F7",
                color: target === t ? "white" : "#4B5563",
                fontWeight: target === t ? "600" : "400",
              }}
            >
              {t === "ALL" ? "Tous" : t === "CONCESSION" ? "Concession" : "eSeller"}
            </button>
          ))}
        </div>
      </div>

      {/* Onglets */}
      <div className="flex gap-1 px-4 py-2 border-b flex-shrink-0 overflow-x-auto" style={{ borderColor: "#E5E7EB" }}>
        {(Object.entries(TAB_LABELS) as [TabKey, string][]).map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className="text-xs px-3 py-1.5 rounded-full whitespace-nowrap flex-shrink-0 transition-colors"
            style={{
              background: tab === key ? "#132238" : "#F4F5F7",
              color: tab === key ? "white" : "#4B5563",
              fontWeight: tab === key ? "600" : "400",
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Contenu */}
      <div className="flex-1 overflow-y-auto p-4">
        {tab === "PERF_CONCESSIONS" && <PerfConcessions rows={concessions.rows} total={concessions.total} />}
        {tab === "PERF_INDIVIDUELLE" && <PerfIndividuelle rows={individuals.rows} total={individuals.total} />}
        {tab === "SOUFFRANCE" && <SufferanceView rows={suffering} />}
        {tab === "PRISE_EN_CHARGE" && <TakeoverView calls={takeover.calls} otherChannels={takeover.otherChannels} />}
        {tab === "SVI" && <SviView svi={svi} emily={emily} />}
      </div>
    </div>
  );
}

"use client";

import { use, useState } from "react";
import Link from "next/link";
import { PLAQUE_PACA_DETOX, ONBOARDING_JUNIOR } from "@/presets";
import type { ScenarioPreset } from "@/schemas/scenario-preset";
import type { Concession, Infomediary, TeamMember } from "@/schemas/upyourleads-config";
import type { Weekday } from "@/schemas/upyourleads-config";

const REGISTRY: Record<string, ScenarioPreset> = {
  "plaque-paca-detox": PLAQUE_PACA_DETOX,
  "onboarding-junior": ONBOARDING_JUNIOR,
};

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

const WEEKDAY_ORDER: Weekday[] = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
const WEEKDAY_LABELS: Record<Weekday, string> = {
  MON: "Lun", TUE: "Mar", WED: "Mer", THU: "Jeu", FRI: "Ven", SAT: "Sam", SUN: "Dim",
};

const INFOMEDIARY_TYPE_LABELS: Record<string, string> = {
  FLUX_CONSTRUCTEUR: "Flux constructeur",
  LABEL_VO: "Label VO constructeur",
  PORTAIL_ANNONCEUR: "Portail annonceur",
  DIGITAL_GROUPE: "Digital groupe / Site web",
  CALLBOT_DEBORDEMENT: "E-MILY (Callbot débordement)",
};

const INFOMEDIARY_TYPE_COLORS: Record<string, string> = {
  FLUX_CONSTRUCTEUR: "#1496B7",
  LABEL_VO: "#58C496",
  PORTAIL_ANNONCEUR: "#9B7EDE",
  DIGITAL_GROUPE: "#F59E0B",
  CALLBOT_DEBORDEMENT: "#E94E77",
};

const UNIVERS_LABELS: Record<string, string> = {
  VN: "Neuf", VO: "Occasion", ATELIER: "Atelier", PRO: "Pro", AUTRE: "Autre",
};

const EMILY_UNIVERS_LABELS: Record<string, string> = {
  NEUF: "Neuf", OCCASION: "Occasion", ATELIER: "Atelier", AUTRE: "Autre", PERSONNALISE: "Personnalisé",
};

const EMILY_TAKEOVER_LABELS: Record<string, string> = {
  AUCUNE: "Pas de prise en charge",
  PRISE_DE_MESSAGE: "Prise de message",
  QUALIFICATION_COMPLETE: "Qualification complète",
};

const ROLE_COLORS: Record<string, string> = {
  VENDEUR: "#132238",
  ESELLER: "#1496B7",
  CHEF_DES_VENTES: "#9B7EDE",
  DIRECTEUR: "#E94E77",
};

const BOT_LABELS: Record<string, string> = {
  DILIGENT: "Diligent ✓",
  CHERRY_PICKER: "Cherry picker",
  STOCK_BLIND: "Stock aveugle",
  OVERWHELMED: "Débordé",
  FOLLOWUP_HOARDER: "Accumulateur",
  PROTOCOL_SKIPPER: "Skip protocole",
};

type StudioTab = "CONCESSIONS" | "INFOMEDIAIRES" | "MATRICE" | "PARCOURS" | "EQUIPE";

/* -------------------------------------------------------------------------- */
/* Sous-composants réutilisables                                              */
/* -------------------------------------------------------------------------- */

function Tag({ children, bg }: { children: React.ReactNode; bg?: string }) {
  return (
    <span
      className="text-[10px] font-semibold px-2 py-0.5 rounded-full text-white"
      style={{ background: bg ?? "#6B7280" }}
    >
      {children}
    </span>
  );
}

function SectionCard({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <div className="bg-white rounded-xl border mb-4" style={{ borderColor: "#E5E7EB" }}>
      {title && (
        <div className="px-5 py-3 border-b text-xs font-semibold uppercase tracking-wider" style={{ borderColor: "#F3F4F6", color: "#132238" }}>
          {title}
        </div>
      )}
      <div className="px-5 py-4">{children}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Tab Concessions                                                            */
/* -------------------------------------------------------------------------- */

function ConcessionTab({ preset }: { preset: ScenarioPreset }) {
  const { concessions, svi } = preset.config;

  function renderHoursRow(c: Concession) {
    return (
      <div className="mt-3">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-gray-400 mb-1.5">Horaires</div>
        <div className="grid grid-cols-7 gap-1">
          {WEEKDAY_ORDER.map((day) => {
            const slots = c.openingHours[day] ?? [];
            const isOpen = slots.length > 0;
            return (
              <div key={day} className="text-center">
                <div className="text-[9px] font-semibold mb-1 text-gray-400">{WEEKDAY_LABELS[day]}</div>
                {isOpen ? (
                  <div
                    className="rounded px-1 py-1 text-[9px] leading-tight"
                    style={{ background: "#F0FDF4", color: "#15803D", border: "1px solid #BBF7D0" }}
                  >
                    {slots.map((s, i) => (
                      <div key={i}>{s.open}–{s.close}</div>
                    ))}
                  </div>
                ) : (
                  <div
                    className="rounded px-1 py-1 text-[9px] leading-tight"
                    style={{ background: "#F9FAFB", color: "#9CA3AF", border: "1px solid #E5E7EB" }}
                  >
                    Fermé
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div>
      {concessions.map((c) => {
        const sviBadge = svi.some((s) => s.infomediaryIds.some((id) => preset.config.infomediaries.find((i) => i.id === id && i.concessionIds.includes(c.id))));
        return (
          <SectionCard key={c.id}>
            <div className="flex items-start justify-between mb-3">
              <div>
                <div className="font-semibold text-sm mb-0.5" style={{ color: "#132238" }}>{c.label}</div>
                <div className="text-xs text-gray-500">{c.district}</div>
              </div>
              <div className="flex gap-1.5 flex-wrap justify-end">
                {c.brands.map((b) => <Tag key={b} bg="#132238">{b}</Tag>)}
                {c.openUnivers.map((u) => <Tag key={u} bg="#1496B7">{UNIVERS_LABELS[u] ?? u}</Tag>)}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-xs mb-3">
              <div><span className="text-gray-400">Adresse : </span>{c.address.street}, {c.address.postalCode} {c.address.city}</div>
              <div><span className="text-gray-400">Tél : </span>{c.standardPhone}</div>
              <div><span className="text-gray-400">Email : </span>{c.email}</div>
              {c.salesPointCode && <div><span className="text-gray-400">Code PDV : </span>{c.salesPointCode}</div>}
            </div>

            {renderHoursRow(c)}

            <div className="mt-3 flex flex-wrap gap-3 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="text-gray-400">Piscine :</span>
                <span
                  className="font-semibold px-1.5 py-0.5 rounded"
                  style={{ background: c.pool.enabled ? "#F0FDF4" : "#F9FAFB", color: c.pool.enabled ? "#15803D" : "#6B7280" }}
                >
                  {c.pool.enabled ? "Activée" : "Désactivée"}
                </span>
                {c.pool.enabled && (
                  <span className="text-gray-500">
                    · infos véhicule {c.pool.showVehicleInfoOnUnassignedLeads ? "visibles" : "masquées"}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-gray-400">E-MILY :</span>
                <span
                  className="font-semibold px-1.5 py-0.5 rounded"
                  style={{ background: c.emily.enabled ? "#FFF0F9" : "#F9FAFB", color: c.emily.enabled ? "#E94E77" : "#6B7280" }}
                >
                  {c.emily.enabled ? "Activée" : "Désactivée"}
                </span>
              </div>
            </div>

            {c.emily.enabled && Object.keys(c.emily.perUnivers).length > 0 && (
              <div className="mt-3 rounded-lg p-3 text-xs" style={{ background: "#FFF5F9" }}>
                <div className="font-semibold mb-2" style={{ color: "#E94E77" }}>Paramétrage E-MILY par univers</div>
                <div className="space-y-1.5">
                  {Object.entries(c.emily.perUnivers).map(([univers, setting]) => (
                    <div key={univers} className="flex items-start gap-2">
                      <span className="font-medium w-20 flex-shrink-0 text-gray-700">{EMILY_UNIVERS_LABELS[univers] ?? univers}</span>
                      <span className="text-gray-500">{EMILY_TAKEOVER_LABELS[setting.takeover] ?? setting.takeover}</span>
                      {setting.hookPhrase && (
                        <span className="text-gray-400 italic truncate max-w-xs">« {setting.hookPhrase} »</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {sviBadge && (
              <div className="mt-2 text-[10px] text-purple-600">
                ⚡ Au moins un infomédiaire SVI rattaché à cette concession
              </div>
            )}
          </SectionCard>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Tab Infomédiaires                                                          */
/* -------------------------------------------------------------------------- */

function InfomediairesTab({ preset }: { preset: ScenarioPreset }) {
  const { infomediaries, svi, concessions } = preset.config;
  const byType = new Map<string, Infomediary[]>();
  for (const info of infomediaries) {
    const list = byType.get(info.type) ?? [];
    list.push(info);
    byType.set(info.type, list);
  }

  return (
    <div>
      {Array.from(byType.entries()).map(([type, list]) => (
        <SectionCard key={type} title={INFOMEDIARY_TYPE_LABELS[type] ?? type}>
          <div className="space-y-3">
            {list.map((info) => {
              const sviConfig = svi.find((s) => s.infomediaryIds.includes(info.id));
              const infoConcs = info.concessionIds.length === 0
                ? concessions.map((c) => c.label)
                : info.concessionIds.map((id) => concessions.find((c) => c.id === id)?.label ?? id);
              return (
                <div key={info.id} className="flex items-start justify-between py-2 border-b last:border-0" style={{ borderColor: "#F3F4F6" }}>
                  <div className="flex items-center gap-2">
                    {info.portalColor && (
                      <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: info.portalColor }} />
                    )}
                    <div>
                      <div className="text-sm font-medium" style={{ color: "#132238" }}>{info.label}</div>
                      <div className="text-[10px] text-gray-400 mt-0.5">
                        Canal : {info.defaultChannel} · Poids : {info.trafficWeight}
                        {" · "}{infoConcs.length === concessions.length ? "Toutes les concessions" : infoConcs.join(", ")}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0 ml-3">
                    <Tag bg={INFOMEDIARY_TYPE_COLORS[type] ?? "#6B7280"}>{type}</Tag>
                    {sviConfig && (
                      <Tag bg="#7C3AED">SVI — {sviConfig.phoneNumber}</Tag>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          {svi.filter((s) => list.some((i) => s.infomediaryIds.includes(i.id))).map((s) => (
            <div key={s.id} className="mt-3 rounded-lg px-3 py-2 text-xs" style={{ background: "#F3F0FF" }}>
              <span className="font-semibold" style={{ color: "#7C3AED" }}>SVI {s.label} </span>
              <span className="text-gray-600">· {s.phoneNumber} · Souffrance après {s.sufferingMinutes} min ouvrées</span>
            </div>
          ))}
        </SectionCard>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Tab Matrice                                                                */
/* -------------------------------------------------------------------------- */

function MatriceTab({ preset }: { preset: ScenarioPreset }) {
  const { sufferingMatrix } = preset.config;
  const { cells, followUpMinutes } = sufferingMatrix;

  const univers = [...new Set(cells.map((c) => c.univers))] as string[];
  const types = [...new Set(cells.map((c) => c.infomediaryType))] as string[];

  function getCell(u: string, t: string) {
    return cells.find((c) => c.univers === u && c.infomediaryType === t);
  }

  return (
    <div>
      <SectionCard title="Matrice Univers × Type d'infomédiaire">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr>
                <th className="text-left pb-2 pr-4 text-gray-400 font-medium">Univers</th>
                {types.map((t) => (
                  <th key={t} className="pb-2 px-2 text-center text-gray-400 font-medium" style={{ minWidth: 90 }}>
                    {(INFOMEDIARY_TYPE_LABELS[t] ?? t).split(" ").slice(0, 2).join(" ")}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {univers.map((u) => (
                <tr key={u} className="border-t" style={{ borderColor: "#F3F4F6" }}>
                  <td className="py-2 pr-4 font-semibold" style={{ color: "#132238" }}>
                    {UNIVERS_LABELS[u] ?? u}
                  </td>
                  {types.map((t) => {
                    const cell = getCell(u, t);
                    if (!cell) return <td key={t} className="py-2 px-2 text-center text-gray-300">—</td>;
                    const souff = cell.minutesBeforeSuffering;
                    const evap = cell.minutesBeforeEvaporation;
                    const souffH = souff >= 60 ? `${Math.floor(souff / 60)}h${souff % 60 ? String(souff % 60).padStart(2, "0") : ""}` : `${souff}min`;
                    const evapH = evap >= 60 ? `${Math.floor(evap / 60)}h${evap % 60 ? String(evap % 60).padStart(2, "0") : ""}` : `${evap}min`;
                    return (
                      <td key={t} className="py-2 px-2 text-center">
                        <div className="text-[10px] font-semibold" style={{ color: "#E94E77" }}>[S] {souffH}</div>
                        <div className="text-[10px] text-gray-400">évap. {evapH}</div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <SectionCard title="Délais de suivi (SUR_RAPPEL · SUR_RDV · PROPOSITION)">
        <div className="grid grid-cols-3 gap-4 text-center">
          {[
            { label: "Rappel dépassé", key: "SUR_RAPPEL", value: followUpMinutes.SUR_RAPPEL },
            { label: "RDV non qualifié", key: "SUR_RDV", value: followUpMinutes.SUR_RDV },
            { label: "Proposition sans retour", key: "PROPOSITION", value: followUpMinutes.PROPOSITION },
          ].map(({ label, value }) => {
            const h = value >= 60 ? `${Math.floor(value / 60)}h${value % 60 ? String(value % 60).padStart(2, "0") : ""}` : `${value}min`;
            return (
              <div key={label} className="rounded-xl p-4" style={{ background: "#F9FAFB" }}>
                <div className="text-xs text-gray-500 mb-1">{label}</div>
                <div className="text-xl font-bold" style={{ color: "#E94E77" }}>{h}</div>
              </div>
            );
          })}
        </div>
      </SectionCard>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Tab Parcours                                                               */
/* -------------------------------------------------------------------------- */

function ParcoursTab({ preset }: { preset: ScenarioPreset }) {
  const { orderGiverJourneys } = preset.config;

  if (orderGiverJourneys.length === 0) {
    return <div className="text-sm text-gray-400 text-center py-8">Aucun parcours donneur d&apos;ordres configuré</div>;
  }

  return (
    <div>
      {orderGiverJourneys.map((j) => (
        <SectionCard key={j.univers} title={`${UNIVERS_LABELS[j.univers] ?? j.univers} — ${j.orderGiver}`}>
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {[
                { label: "Essai obligatoire (VN)", active: j.requireTestDriveProposal },
                { label: "Vidéo présentation (VO)", active: j.requirePresentationVideo },
                { label: "Formulaire reprise (si VO)", active: j.requireTradeInFormWhenTradeIn },
                { label: `Push CRM requis${j.externalCrmName ? ` (${j.externalCrmName})` : ""}`, active: j.requireExternalCrmPushBeforeSuccess },
              ].map(({ label, active }) => (
                <span
                  key={label}
                  className="text-[10px] font-semibold px-2 py-1 rounded-full"
                  style={{ background: active ? "#F0FDF4" : "#F3F4F6", color: active ? "#15803D" : "#9CA3AF", border: `1px solid ${active ? "#BBF7D0" : "#E5E7EB"}` }}
                >
                  {active ? "✓ " : "✗ "}{label}
                </span>
              ))}
              {j.minAttemptsBeforeFailure > 0 && (
                <span className="text-[10px] font-semibold px-2 py-1 rounded-full" style={{ background: "#FFF5F0", color: "#F59E0B", border: "1px solid #FED7AA" }}>
                  Min. {j.minAttemptsBeforeFailure} tentative(s) avant échec
                </span>
              )}
            </div>

            {j.requiredFields.length > 0 && (
              <div>
                <div className="text-[10px] text-gray-400 uppercase tracking-wider mb-1.5">Champs obligatoires</div>
                <div className="flex flex-wrap gap-1">
                  {j.requiredFields.map((f) => (
                    <span key={f} className="text-[10px] px-1.5 py-0.5 rounded bg-gray-100 text-gray-600 font-mono">{f}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </SectionCard>
      ))}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Tab Équipe                                                                 */
/* -------------------------------------------------------------------------- */

function EquipeTab({ preset }: { preset: ScenarioPreset }) {
  const { team, concessions } = preset.config;

  const byRole = new Map<string, TeamMember[]>();
  const roleOrder = ["DIRECTEUR", "CHEF_DES_VENTES", "ESELLER", "VENDEUR"];
  for (const r of roleOrder) byRole.set(r, []);
  for (const m of team) {
    const list = byRole.get(m.role) ?? [];
    list.push(m);
    byRole.set(m.role, list);
  }

  const roleLabels: Record<string, string> = {
    DIRECTEUR: "Directeur",
    CHEF_DES_VENTES: "Chef des ventes",
    ESELLER: "E-seller (BDC)",
    VENDEUR: "Vendeur",
  };

  return (
    <div>
      {roleOrder.map((role) => {
        const members = byRole.get(role) ?? [];
        if (members.length === 0) return null;
        return (
          <SectionCard key={role} title={roleLabels[role] ?? role}>
            <div className="space-y-3">
              {members.map((m) => {
                const memberConcs = m.concessionIds.map((id) => concessions.find((c) => c.id === id)?.label ?? id);
                return (
                  <div key={m.id} className="flex items-start gap-3 py-2 border-b last:border-0" style={{ borderColor: "#F3F4F6" }}>
                    <div
                      className="w-8 h-8 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0"
                      style={{ background: ROLE_COLORS[m.role] ?? "#6B7280" }}
                    >
                      {m.displayName.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <span className="font-medium text-sm" style={{ color: "#132238" }}>{m.displayName}</span>
                        {m.bot && (
                          <span
                            className="text-[9px] font-semibold px-1.5 py-0.5 rounded"
                            style={{ background: "#FFF3CD", color: "#856404" }}
                          >
                            Bot IA — {BOT_LABELS[m.bot.archetype] ?? m.bot.archetype} ({Math.round(m.bot.intensity * 100)}%)
                          </span>
                        )}
                        {m.absent && <span className="text-[9px] px-1.5 py-0.5 rounded bg-red-50 text-red-500 font-semibold">Absent</span>}
                      </div>
                      <div className="text-[10px] text-gray-400">
                        {memberConcs.join(" · ")}
                        {m.univers.length > 0 && ` · ${m.univers.map((u) => UNIVERS_LABELS[u] ?? u).join(", ")}`}
                        {m.note && ` · ${m.note}`}
                      </div>
                      {m.restDays.length > 0 && (
                        <div className="text-[10px] text-gray-400 mt-0.5">
                          Repos : {m.restDays.map((d) => WEEKDAY_LABELS[d]).join(", ")}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </SectionCard>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Page principale                                                            */
/* -------------------------------------------------------------------------- */

const TABS: { id: StudioTab; label: string }[] = [
  { id: "CONCESSIONS", label: "Concessions" },
  { id: "INFOMEDIAIRES", label: "Infomédiaires" },
  { id: "MATRICE", label: "Matrice souffrance" },
  { id: "PARCOURS", label: "Parcours DO" },
  { id: "EQUIPE", label: "Équipe" },
];

export default function StudioSlugPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const preset = REGISTRY[slug] ?? null;
  const [tab, setTab] = useState<StudioTab>("CONCESSIONS");

  if (!preset) {
    return (
      <main className="min-h-screen flex items-center justify-center p-8" style={{ background: "#F4F5F7" }}>
        <div className="text-center">
          <div className="text-sm text-gray-500 mb-4">Scénario introuvable : {slug}</div>
          <Link href="/studio" className="text-sm font-semibold" style={{ color: "#E94E77" }}>← Retour Studio</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen" style={{ background: "#F4F5F7" }}>
      {/* Header */}
      <div className="bg-white border-b sticky top-0 z-10" style={{ borderColor: "#E5E7EB" }}>
        <div className="max-w-4xl mx-auto px-6 py-3">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-3">
              <Link href="/studio" className="text-xs font-semibold flex items-center gap-1" style={{ color: "#E94E77" }}>
                ← Studio
              </Link>
              <span className="text-gray-300">/</span>
              <div>
                <span className="font-semibold text-sm" style={{ color: "#132238" }}>{preset.label}</span>
                <span
                  className="ml-2 text-[10px] font-semibold px-2 py-0.5 rounded-full text-white"
                  style={{ background: preset.mode === "DETOX_SENIOR" ? "#9B7EDE" : "#1496B7" }}
                >
                  {preset.mode === "DETOX_SENIOR" ? "Detox Senior" : "Onboarding Junior"}
                </span>
              </div>
            </div>
            <div className="flex gap-2">
              <Link
                href={`/studio/${slug}/live`}
                className="text-xs px-3 py-1.5 rounded-lg font-semibold text-white"
                style={{ background: "#1496B7" }}
              >
                Live Monitor
              </Link>
              <Link
                href={`/play/${slug}`}
                className="text-xs px-3 py-1.5 rounded-lg font-semibold"
                style={{ background: "#F4F5F7", color: "#132238" }}
              >
                Ouvrir le jeu →
              </Link>
            </div>
          </div>
          {/* Onglets */}
          <div className="flex gap-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors"
                style={{
                  background: tab === t.id ? "#132238" : "transparent",
                  color: tab === t.id ? "white" : "#6B7280",
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Contenu */}
      <div className="max-w-4xl mx-auto px-6 py-6">
        {tab === "CONCESSIONS" && <ConcessionTab preset={preset} />}
        {tab === "INFOMEDIAIRES" && <InfomediairesTab preset={preset} />}
        {tab === "MATRICE" && <MatriceTab preset={preset} />}
        {tab === "PARCOURS" && <ParcoursTab preset={preset} />}
        {tab === "EQUIPE" && <EquipeTab preset={preset} />}
      </div>
    </main>
  );
}

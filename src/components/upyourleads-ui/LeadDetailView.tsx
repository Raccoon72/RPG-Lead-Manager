"use client";

import { useGameStore, getPreset } from "@/store/game-store";
import { areCoordinatesMasked } from "@/engine/infomediary-street";
import type { LeadState } from "@/schemas/lead-state";
import { ChevronLeft, MessageSquare, Phone, Calendar, ChevronDown } from "lucide-react";
import { useState } from "react";

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function receptivityLabel(r: string): { icon: string; label: string; color: string } {
  if (r === "HOT") return { icon: "🔥", label: "Chaud", color: "#EF4444" };
  if (r === "WARM") return { icon: "⛅", label: "Tiède", color: "#F59E0B" };
  if (r === "COLD") return { icon: "❄️", label: "Froid", color: "#6B7280" };
  return { icon: "—", label: "NC", color: "#9CA3AF" };
}

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" });
}

/* -------------------------------------------------------------------------- */
/* Section pliable                                                            */
/* -------------------------------------------------------------------------- */

function Section({ title, children, defaultOpen = true }: { title: string; children: React.ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border rounded-xl mb-3 overflow-hidden" style={{ borderColor: "#E5E7EB" }}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-4 py-3 text-left"
        style={{ background: "#F9FAFB" }}
      >
        <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: "#132238" }}>{title}</span>
        <ChevronDown size={14} className="text-gray-400 transition-transform" style={{ transform: open ? "rotate(180deg)" : "none" }} />
      </button>
      {open && <div className="px-4 py-3 bg-white">{children}</div>}
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between py-1.5 border-b last:border-0" style={{ borderColor: "#F3F4F6" }}>
      <span className="text-xs text-gray-500 flex-shrink-0 w-36">{label}</span>
      <span className="text-xs font-medium text-right flex-1 ml-2" style={{ color: "#132238" }}>{value || "—"}</span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Vue principale                                                             */
/* -------------------------------------------------------------------------- */

export default function LeadDetailView() {
  const session = useGameStore((s) => s.session);
  const gameState = useGameStore((s) => s.gameState);
  const setView = useGameStore((s) => s.setView);
  const openCallWidget = useGameStore((s) => s.openCallWidget);
  const selectLead = useGameStore((s) => s.selectLead);
  const scheduleCallback = useGameStore((s) => s.scheduleCallback);
  const scheduleAppointment = useGameStore((s) => s.scheduleAppointment);
  const addToast = useGameStore((s) => s.addToast);

  const preset = session ? getPreset(session.slug) : null;

  if (!gameState || !preset) return null;

  const lead = gameState.leads.find((l) => l.id === gameState.selectedLeadId);
  if (!lead) return <div className="flex items-center justify-center h-full text-gray-400 text-sm">Lead introuvable</div>;

  const isMasked = areCoordinatesMasked(lead);
  const receptivity = receptivityLabel(lead.client.receptivity);
  const concession = preset.config.concessions.find((c) => c.id === lead.concessionId);
  const assignedMember = preset.config.team.find((m) => m.id === lead.assignedMemberId);
  const infomediary = preset.config.infomediaries.find((i) => i.id === lead.campaign.infomediaryId);
  const isEvaporated = lead.pedestrian.lane === "EVAPORATED";

  function handleBack() {
    selectLead(null);
    setView("LEADS");
  }

  function handleCallback() {
    if (!lead || isEvaporated) return;
    scheduleCallback(lead.id, gameState!.simMs);
  }

  function handleAppointment() {
    if (!lead || isEvaporated) return;
    scheduleAppointment(lead.id, gameState!.simMs);
  }

  function handleCommentaire() {
    addToast({ type: "INFO", label: "Commentaire — disponible en Jalon 5" });
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header sticky */}
      <div
        className="flex-shrink-0 px-4 py-3 border-b"
        style={{ background: "white", borderColor: "#E5E7EB" }}
      >
        {/* Retour + titre */}
        <div className="flex items-center gap-2 mb-3">
          <button onClick={handleBack} className="flex items-center gap-1 text-sm font-medium" style={{ color: "#E94E77" }}>
            <ChevronLeft size={16} />
            Retour
          </button>
          <span className="text-gray-300">|</span>
          <h2 className="font-semibold text-sm flex items-center gap-2" style={{ color: "#132238" }}>
            {isMasked ? "Coordonnées masquées" : `${lead.client.firstName || ""} ${lead.client.lastName || ""}`.trim()}
            <span className="text-gray-400 font-normal">#{lead.id}</span>
            {lead.suffering.active && (
              <span className="text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full" style={{ background: "#E94E77" }}>S</span>
            )}
          </h2>
        </div>

        {/* Meta */}
        <div className="flex items-center gap-2 text-[10px] text-gray-500 mb-3">
          <span>{lead.client.univers}</span>
          <span>·</span>
          <span>{assignedMember?.displayName ?? "Non affecté"}</span>
          <span>·</span>
          <span>{concession?.label ?? lead.concessionId}</span>
        </div>

        {/* 4 CTA */}
        <div className="flex gap-2 flex-wrap">
          <button
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-xs font-semibold transition-opacity hover:opacity-90"
            style={{ background: "#E94E77" }}
            onClick={handleCommentaire}
          >
            <MessageSquare size={12} />
            + Commentaire
          </button>
          <button
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-40"
            style={{ background: "#9B7EDE" }}
            onClick={handleCallback}
            disabled={isEvaporated}
          >
            <Phone size={12} />
            Rappel
          </button>
          <button
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-xs font-semibold transition-opacity hover:opacity-90 disabled:opacity-40"
            style={{ background: "#5D9CEC" }}
            onClick={handleAppointment}
            disabled={isEvaporated}
          >
            <Calendar size={12} />
            Rendez-vous
          </button>
          <button
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-xs font-semibold transition-opacity hover:opacity-90"
            style={{ background: "#132238" }}
            onClick={() => openCallWidget(lead.id)}
          >
            <Phone size={12} />
            Appeler
          </button>
        </div>
      </div>

      {/* Corps scrollable */}
      <div className="flex-1 overflow-y-auto px-4 py-3">
        {/* SVI banner */}
        {isMasked && (
          <div
            className="flex items-center gap-2 rounded-lg px-3 py-2 mb-3 text-xs"
            style={{ background: "#F3F0FF", color: "#7C3AED" }}
          >
            <span className="font-bold">SVI</span>
            <span>Composez le {preset.config.svi.find((s) => s.id === lead.svi?.sviId)?.phoneNumber ?? "?"} pour débloquer les coordonnées</span>
          </div>
        )}

        {/* E-MILY banner */}
        {lead.emily && (
          <div
            className="flex items-start gap-2 rounded-lg px-3 py-2 mb-3 text-xs"
            style={{ background: "#E0F7FA", color: "#0E7490" }}
          >
            <span className="font-bold flex-shrink-0">E-MILY</span>
            <span>{lead.emily.summary || "Appel pris en charge automatiquement"}</span>
          </div>
        )}

        {/* INFORMATIONS CLIENT */}
        <Section title="Informations client">
          <div className="flex items-center gap-2 mb-3">
            <span className="text-sm font-semibold" style={{ color: "#132238" }}>
              {lead.client.civility !== "NC" ? lead.client.civility + " " : ""}
              {isMasked ? "Coordonnées masquées" : `${lead.client.firstName} ${lead.client.lastName}`}
            </span>
            <span className="text-sm">{receptivity.icon}</span>
            <span className="text-xs" style={{ color: receptivity.color }}>{receptivity.label}</span>
          </div>
          <InfoRow label="Email" value={isMasked ? "Masqué" : lead.client.email} />
          <InfoRow label="Mobile" value={isMasked ? "Masqué" : lead.client.mobilePhone} />
          <InfoRow label="Téléphone" value={isMasked ? "Masqué" : lead.client.landlinePhone} />
          <InfoRow label="Type" value={lead.client.customerType === "PARTICULIER" ? "Particulier" : "Professionnel"} />
          <InfoRow label="Ville" value={`${lead.client.city} (${lead.client.postalCode})`} />
        </Section>

        {/* CAMPAGNE */}
        <Section title="Campagne & Journal du lead">
          <InfoRow label="Infomédiaire" value={infomediary?.label ?? lead.campaign.infomediaryId} />
          <InfoRow label="Campagne" value={`${lead.campaign.label} (#${lead.campaign.campaignNumber})`} />
          <InfoRow label="Reçu le" value={formatDate(lead.receivedAt)} />
          <InfoRow label="1re prise en charge" value={formatDate(lead.firstHandledAt)} />
          <div className="mt-3 space-y-2">
            {lead.journal.slice(0, 5).map((e) => (
              <div key={e.id} className="flex items-start gap-2 text-xs">
                <span className="text-gray-400 flex-shrink-0 w-28">{formatDate(e.at)}</span>
                <div>
                  <span className="font-semibold" style={{ color: "#132238" }}>{e.title}</span>
                  {e.comment && <p className="text-gray-500 mt-0.5">{e.comment}</p>}
                </div>
              </div>
            ))}
            {lead.journal.length > 5 && (
              <p className="text-xs text-gray-400">{lead.journal.length - 5} entrée(s) supplémentaire(s)…</p>
            )}
          </div>
        </Section>

        {/* DESCRIPTION */}
        <Section title="Description de la demande">
          <div className="flex flex-wrap gap-3 mb-3">
            {[
              { label: "Reprise", value: lead.demand.tradeIn },
              { label: "Financement", value: lead.demand.financing },
              { label: "Essai", value: lead.demand.testDriveRequest },
              { label: "Urgent", value: lead.demand.urgent },
            ].map(({ label, value }) => (
              <div key={label} className="flex items-center gap-1.5">
                <span
                  className="text-xs font-semibold px-2 py-0.5 rounded-full text-white"
                  style={{ background: value ? "#1496B7" : "#9CA3AF" }}
                >
                  {label}
                </span>
                <span className="text-xs" style={{ color: "#1496B7" }}>{value ? "Oui" : "Non"}</span>
              </div>
            ))}
          </div>
          {lead.demand.details && (
            <p className="text-xs text-gray-600 leading-relaxed">{lead.demand.details}</p>
          )}
        </Section>

        {/* VÉHICULE SOUHAITÉ */}
        <Section title="Véhicule souhaité">
          <InfoRow label="Marque" value={lead.wantedVehicle.brand} />
          <InfoRow label="Modèle" value={lead.wantedVehicle.model} />
          <InfoRow label="Énergie" value={lead.wantedVehicle.fuel} />
          <InfoRow label="Budget" value={lead.wantedVehicle.budgetEur ? `${lead.wantedVehicle.budgetEur.toLocaleString("fr-FR")} €` : null} />
          <InfoRow label="Réf. stock" value={lead.wantedVehicle.stockReference} />
          {!lead.wantedVehicle.stockReference && (
            <button
              className="mt-2 w-full py-2 rounded-lg text-sm font-semibold text-white transition-opacity hover:opacity-90"
              style={{ background: "#1496B7" }}
              onClick={() => alert("Parcourir le stock : disponible en Jalon 4")}
            >
              Parcourir le stock
            </button>
          )}
        </Section>
      </div>
    </div>
  );
}

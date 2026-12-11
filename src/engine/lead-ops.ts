/** Opérations pures communes sur une fiche lead (journal, réceptivité, verrou). */
import type { Receptivity } from "../schemas/common";
import type { JournalEntry, LeadState, LeadStatus } from "../schemas/lead-state";

export const CLOSED_STATUSES: ReadonlySet<LeadStatus> = new Set(["CLOS_SUCCES", "CLOS_ECHEC", "EVAPORE"]);

export const iso = (ms: number) => new Date(ms).toISOString();

export function isOpenLead(lead: LeadState): boolean {
  return lead.isAccessibleInLms && !CLOSED_STATUSES.has(lead.status);
}

/** Toute action sur un lead évaporé est refusée : l'évaporation est irréversible. */
export function assertAccessible(lead: LeadState): void {
  if (!lead.isAccessibleInLms) throw new Error(`Lead ${lead.id} verrouillé : il est parti chez la concurrence`);
}

export function withJournal(lead: LeadState, entry: Omit<JournalEntry, "id" | "statusAtTime"> & { statusAtTime?: LeadStatus }): LeadState {
  const full: JournalEntry = { ...entry, id: `${lead.id}-${lead.journal.length + 1}`, statusAtTime: entry.statusAtTime ?? lead.status };
  return { ...lead, journal: [full, ...lead.journal] };
}

/** Dégrade la réceptivité d'un cran : chaud → tiède, tout le reste → froid. */
export function degradeReceptivity(r: Receptivity): Receptivity {
  return r === "HOT" ? "WARM" : "COLD";
}

export function markHandled(lead: LeadState, nowMs: number): LeadState {
  return lead.firstHandledAt ? lead : { ...lead, firstHandledAt: iso(nowMs) };
}

/** Lead d'un infomédiaire rattaché à un SVI dont le client n'a pas encore été joint via le SVI. */
export function areCoordinatesMasked(lead: LeadState): boolean {
  return lead.svi !== null && !lead.svi.coordinatesUnlocked;
}

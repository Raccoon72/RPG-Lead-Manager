import { z } from "zod";

/**
 * Primitives partagées par tous les contrats de données.
 * Aucune donnée métier (marque, concession, SLA…) n'est codée en dur ici :
 * seuls les vocabulaires fermés visibles dans Upyourleads sont des enums.
 */

export const IdSchema = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z0-9][a-z0-9-_]*$/, "Identifiant attendu en kebab-case (a-z, 0-9, -, _)");
export type Id = z.infer<typeof IdSchema>;

export const IsoDateTimeSchema = z.iso.datetime({ offset: true });
export const IsoDateSchema = z.iso.date();

/** "HH:MM" sur 24 h. */
export const TimeOfDaySchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Heure attendue au format HH:MM");

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
}

/**
 * Univers Upyourleads. Capture « Modifier une Concession » :
 * Univers neuf, occasion, atelier, pro (multi-projet), autre.
 */
export const UniversSchema = z.enum(["VN", "VO", "ATELIER", "PRO", "AUTRE"]);
export type Univers = z.infer<typeof UniversSchema>;

export const UNIVERS_LABELS: Record<Univers, string> = {
  VN: "Univers neuf",
  VO: "Univers occasion",
  ATELIER: "Univers atelier",
  PRO: "Univers pro (multi-projet)",
  AUTRE: "Univers autre",
};

/** Parc de stock (capture « Performance des stocks » : Total VO / VN / VD). */
export const ParcSchema = z.enum(["VN", "VD", "VO"]);
export type Parc = z.infer<typeof ParcSchema>;

/** Types d'infomédiaire paramétrables dans le Studio CSM. */
export const InfomediaryTypeSchema = z.enum([
  "FLUX_CONSTRUCTEUR",
  "LABEL_VO",
  "PORTAIL_ANNONCEUR",
  "DIGITAL_GROUPE",
  "TELEPHONE_SVI",
  /** Callbot de débordement (E-MILY) : leads créés par les appels non décrochés en concession. */
  "CALLBOT_DEBORDEMENT",
]);
export type InfomediaryType = z.infer<typeof InfomediaryTypeSchema>;

/**
 * Canal d'entrée (icônes de la colonne « Canal » de Mes tâches).
 * Incertain : l'icône « maison » n'est pas légendée sur les captures ;
 * elle est interprétée comme un contact physique / showroom.
 */
export const ChannelSchema = z.enum(["EMAIL", "WEB", "TELEPHONE", "SHOWROOM"]);
export type Channel = z.infer<typeof ChannelSchema>;

/** Les 5 types stricts de souffrance (Reporting > Performance individuelle - Souffrance). */
export const SufferingTypeSchema = z.enum(["CLASSIQUE", "SVI", "SUR_RAPPEL", "SUR_RDV", "PROPOSITION"]);
export type SufferingType = z.infer<typeof SufferingTypeSchema>;

/** Bots IA joués par l'équipe virtuelle et corrigés par l'encadrant. */
export const BotArchetypeSchema = z.enum([
  "DILIGENT",
  "CHERRY_PICKER",
  "STOCK_BLIND",
  "OVERWHELMED",
  "FOLLOWUP_HOARDER",
  "PROTOCOL_SKIPPER",
]);
export type BotArchetype = z.infer<typeof BotArchetypeSchema>;

export const ReceptivitySchema = z.enum(["NC", "HOT", "WARM", "COLD"]);
export type Receptivity = z.infer<typeof ReceptivitySchema>;

export const FuelSchema = z.enum(["ESSENCE", "DIESEL", "HYBRIDE", "HYBRIDE_RECHARGEABLE", "ELECTRIQUE", "GPL", "AUTRE"]);
export type Fuel = z.infer<typeof FuelSchema>;

export const GearboxSchema = z.enum(["MANUELLE", "AUTOMATIQUE"]);

/** Actions du menu « Action sur le lead » (9 visibles sur la capture). */
export const LeadActionSchema = z.enum([
  "TRANSFER_LEAD_AND_CALLBACK",
  "CHANGE_CONCESSION",
  "CLOSE_SUCCESS",
  "CLOSE_FAILURE",
  "PROPOSAL_SENT",
  "PUSH_EXTERNAL_CRM",
  "NEW_MESSAGE",
  "SEND_PRESENTATION_VIDEO",
  "SEND_TRADE_IN_FORM",
]);
export type LeadAction = z.infer<typeof LeadActionSchema>;

/** Signale les doublons d'identifiants dans une liste. */
export function findDuplicates(values: readonly string[]): string[] {
  const seen = new Set<string>();
  const dups = new Set<string>();
  for (const v of values) {
    if (seen.has(v)) dups.add(v);
    seen.add(v);
  }
  return [...dups];
}

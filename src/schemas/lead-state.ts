import { z } from "zod";
import {
  ChannelSchema,
  FuelSchema,
  GearboxSchema,
  IdSchema,
  IsoDateSchema,
  IsoDateTimeSchema,
  ParcSchema,
  ReceptivitySchema,
  SufferingTypeSchema,
  UniversSchema,
} from "./common";

/**
 * Fiche lead Upyourleads (captures « Gilles Gros #3918279 »), enrichie de l'état
 * du piéton dans la Rue des Infomédiaires.
 */

/* ----------------------------- Statuts ------------------------------------ */

/**
 * Statuts visibles : « A traiter en concession », « A rappeler par le vendeur »,
 * « En attente de rendez-vous », « En attente retour proposition », et dans le
 * Tableau de bord « Rendez-vous à confirmer / confirmés », « Commandes », « Échecs ».
 * « En souffrance » est affiché comme statut dans Mes tâches mais porté ici par
 * `suffering` (la fiche garde son statut + pastille [S]).
 * `EVAPORE` est propre au jeu (lead parti chez la concurrence, verrouillé).
 */
export const LeadStatusSchema = z.enum([
  "A_TRAITER_EN_CONCESSION",
  "A_RAPPELER_PAR_LE_VENDEUR",
  "EN_ATTENTE_DE_RENDEZ_VOUS",
  "RENDEZ_VOUS_A_CONFIRMER",
  "RENDEZ_VOUS_CONFIRME",
  "EN_ATTENTE_RETOUR_PROPOSITION",
  "CLOS_SUCCES",
  "CLOS_ECHEC",
  "EVAPORE",
]);
export type LeadStatus = z.infer<typeof LeadStatusSchema>;

export const CLOSED_STATUSES: readonly LeadStatus[] = ["CLOS_SUCCES", "CLOS_ECHEC", "EVAPORE"];

/* ------------------------- Informations client ---------------------------- */

export const ConsentValueSchema = z.enum(["NON_RENSEIGNE", "OUI", "NON"]);

export const ClientInfoSchema = z.object({
  univers: UniversSchema,
  receptivity: ReceptivitySchema,
  customerType: z.enum(["PARTICULIER", "PROFESSIONNEL"]),
  civility: z.enum(["MADAME", "MONSIEUR", "NC"]),
  lastName: z.string(),
  firstName: z.string(),
  birthDate: IsoDateSchema.nullable(),
  email: z.email().nullable(),
  landlinePhone: z.string().nullable(),
  mobilePhone: z.string().nullable(),
  preferredContact: z.enum(["TELEPHONE", "EMAIL"]),
  address: z.string(),
  addressComplement: z.string(),
  postalCode: z.string(),
  city: z.string(),
  /** URL de provenance (ex. page reprise du site groupe). */
  source: z.string(),
  subject: z.string(),
  note: z.string(),
  consents: z.object({
    telephone: ConsentValueSchema,
    email: ConsentValueSchema,
    sms: ConsentValueSchema,
    courrier: ConsentValueSchema,
  }),
  /** « Le client ne souhaite pas que ses données soient conservées après le traitement de la demande ». */
  dataRetentionOptOut: z.boolean(),
});

/* ------------------------------- Campagne --------------------------------- */

export const CampaignSchema = z.object({
  /** Ex. « LEADS SANS PDV ». */
  label: z.string().min(1),
  /** Ex. 40729 dans « (#40729) ». */
  campaignNumber: z.number().int().positive(),
  infomediaryId: IdSchema,
});

/* ---------------------------- Journal du lead ----------------------------- */

export const JournalEventKindSchema = z.enum([
  "LEAD_CREATED",
  "CLIENT_INFO_UPDATED",
  "COMMENT",
  "CALLBACK_PLANNED",
  "APPOINTMENT_PLANNED",
  "CALL_ATTEMPT",
  "LEAD_SUFFERING",
  "TRANSFER",
  "CONCESSION_CHANGED",
  "PROPOSAL_SENT",
  "EXTERNAL_CRM_PUSH",
  "MESSAGE_SENT",
  "PRESENTATION_VIDEO_SENT",
  "TRADE_IN_FORM_SENT",
  "CLOSED_SUCCESS",
  "CLOSED_FAILURE",
  "EMILY_INTERCEPTION",
  "MANAGER_NOTE",
  "MANAGER_NOTIFICATION",
  "EVAPORATED",
]);
export type JournalEventKind = z.infer<typeof JournalEventKindSchema>;

export const JournalActorSchema = z.discriminatedUnion("kind", [
  /** Utilisateur nommé (vendeur, encadrant). */
  z.object({ kind: z.literal("USER"), memberId: IdSchema }),
  /** Événement automatique, affiché « Upyourleads ». */
  z.object({ kind: z.literal("SYSTEM") }),
  z.object({ kind: z.literal("EMILY") }),
]);

export const JournalEntrySchema = z.object({
  id: z.string().min(1),
  at: IsoDateTimeSchema,
  /** Badge de statut affiché sur l'entrée (statut du lead à cet instant). */
  statusAtTime: LeadStatusSchema,
  actor: JournalActorSchema,
  kind: JournalEventKindSchema,
  /** Titre en capitales (ex. « LEAD EN SOUFFRANCE »). */
  title: z.string().min(1),
  comment: z.string().nullable(),
  /** Pastille [S] sur l'entrée. */
  suffering: z.boolean(),
});
export type JournalEntry = z.infer<typeof JournalEntrySchema>;

/* -------------------------- Description demande --------------------------- */

const YesNo = z.boolean();

export const ClientDemandSchema = z.object({
  /**
   * Segment « Demande de renseignements | Achat d'un Véhicule ». Incertain :
   * la capture ne permet pas de savoir si les deux peuvent être actifs.
   */
  requestType: z.enum(["DEMANDE_RENSEIGNEMENTS", "ACHAT_VEHICULE"]).nullable(),
  tradeIn: YesNo,
  financing: YesNo,
  saleToDealer: YesNo,
  testDriveRequest: YesNo,
  urgent: YesNo,
  details: z.string(),
});

export const DesiredDelaySchema = z.enum(["IMMEDIAT", "MOINS_1_MOIS", "UN_A_TROIS_MOIS", "PLUS_3_MOIS", "NC"]);

export const WantedVehicleSchema = z.object({
  type: ParcSchema.nullable(),
  /** Référence du faux parc, remplie via « Parcourir le stock ». */
  stockReference: z.string().nullable(),
  registration: z.string().nullable(),
  brand: z.string().nullable(),
  model: z.string(),
  trim: z.string(),
  fuel: FuelSchema.nullable(),
  gearbox: GearboxSchema.nullable(),
  mileage: z.number().int().min(0).nullable(),
  options: z.string(),
  accessories: z.string(),
  color: z.string(),
  desiredDelay: DesiredDelaySchema.nullable(),
  firstRegistrationDate: IsoDateSchema.nullable(),
  budgetEur: z.number().min(0).nullable(),
  vin: z.string().nullable(),
  sourceUrl: z.string(),
  adReference: z.string(),
  extraInfo: z.string(),
  otherRequests: z.string(),
});

export const VehicleConditionSchema = z.enum(["TRES_BON", "BON", "MOYEN", "MAUVAIS"]);

export const TradeInSchema = z.object({
  type: ParcSchema.nullable(),
  registration: z.string().nullable(),
  brand: z.string().nullable(),
  model: z.string(),
  trim: z.string(),
  fuel: FuelSchema.nullable(),
  gearbox: GearboxSchema.nullable(),
  mileage: z.number().int().min(0).nullable(),
  generalCondition: VehicleConditionSchema.nullable(),
  color: z.string(),
  firstRegistrationDate: IsoDateSchema.nullable(),
  estimateEur: z.number().min(0).nullable(),
  vin: z.string().nullable(),
  extraInfo: z.string(),
});

/* --------------------------- Rappels & RDV -------------------------------- */

export const ScheduleItemStatusSchema = z.enum(["PLANIFIE", "FAIT", "DEPASSE", "ANNULE"]);

export const CallbackSchema = z.object({
  id: z.string().min(1),
  dueAt: IsoDateTimeSchema,
  comment: z.string(),
  createdBy: IdSchema,
  status: ScheduleItemStatusSchema,
});

export const AppointmentSchema = z.object({
  id: z.string().min(1),
  at: IsoDateTimeSchema,
  type: z.enum(["SUR_PLACE", "APPEL_TELEPHONIQUE", "EN_VISIO"]),
  durationMinutes: z.number().int().positive(),
  comment: z.string(),
  createdBy: IdSchema,
  confirmed: z.boolean(),
  status: ScheduleItemStatusSchema,
});

export const ContactAttemptSchema = z.object({
  at: IsoDateTimeSchema,
  channel: z.enum(["APPEL", "SMS", "EMAIL", "MESSAGE"]),
  outcome: z.enum(["JOINT", "MESSAGERIE", "PAS_DE_REPONSE", "ENVOYE"]),
  /** Appel passé par le numéro SVI de mise en relation. */
  viaSvi: z.boolean().default(false),
});
export type ContactAttempt = z.infer<typeof ContactAttemptSchema>;

/* ------------------------------ SVI / E-MILY ------------------------------ */

/** Lead d'un infomédiaire rattaché à un SVI : coordonnées masquées jusqu'au contact via le SVI. */
export const SviStateSchema = z.object({
  sviId: IdSchema,
  coordinatesUnlocked: z.boolean(),
  unlockedAt: IsoDateTimeSchema.nullable(),
});

/** Lead créé par E-MILY (callbot de débordement) sur un appel non décroché. */
export const EmilyLeadSchema = z.object({
  qualified: z.boolean(),
  summary: z.string(),
});

/* --------------------------- Souffrance --------------------------------- */

export const SufferingStateSchema = z.object({
  active: z.boolean(),
  currentType: SufferingTypeSchema.nullable(),
  since: IsoDateTimeSchema.nullable(),
  /** Historique de passages en souffrance (une fiche peut tomber plusieurs fois). */
  history: z.array(z.object({ type: SufferingTypeSchema, at: IsoDateTimeSchema })),
});

/* --------------------- Piéton dans la Rue des Infomédiaires --------------- */

export const StreetLaneSchema = z.enum(["GREEN", "ORANGE", "RED", "WAITING_ROOM", "EVAPORATED", "CONVERTED"]);

export const PedestrianStateSchema = z.object({
  portalInfomediaryId: IdSchema,
  lane: StreetLaneSchema,
  /** 0 = sortie du portail, 1 = porte « Concurrence ». */
  progress: z.number().min(0).max(1),
  sufferingBadge: z.boolean(),
  enteredStreetAt: IsoDateTimeSchema,
  /** Rappel/RDV futur : client sécurisé en Salle d'Attente jusqu'à cette échéance. */
  waitingRoomUntil: IsoDateTimeSchema.nullable(),
  evaporatedAt: IsoDateTimeSchema.nullable(),
});

/* ------------------------------ Lead complet ------------------------------ */

export const LeadStateSchema = z
  .object({
    id: z.number().int().positive(),
    status: LeadStatusSchema,
    concessionId: IdSchema,
    assignedMemberId: IdSchema.nullable(),
    channel: ChannelSchema,
    receivedAt: IsoDateTimeSchema,
    firstHandledAt: IsoDateTimeSchema.nullable(),
    /** Échéances calculées par le moteur depuis la matrice (gelées hors horaires). */
    sufferingDeadlineAt: IsoDateTimeSchema.nullable(),
    evaporationDeadlineAt: IsoDateTimeSchema.nullable(),
    client: ClientInfoSchema,
    campaign: CampaignSchema,
    journal: z.array(JournalEntrySchema),
    demand: ClientDemandSchema,
    wantedVehicle: WantedVehicleSchema,
    tradeIn: TradeInSchema.nullable(),
    callbacks: z.array(CallbackSchema),
    appointments: z.array(AppointmentSchema),
    contactAttempts: z.array(ContactAttemptSchema),
    externalCrmPush: z.object({ at: IsoDateTimeSchema, externalId: z.string() }).nullable(),
    svi: SviStateSchema.nullable(),
    emily: EmilyLeadSchema.nullable().default(null),
    suffering: SufferingStateSchema,
    pedestrian: PedestrianStateSchema,
    /** `false` = lead verrouillé/grisé dans Upyourleads (après évaporation). */
    isAccessibleInLms: z.boolean(),
  })
  .superRefine((lead, ctx) => {
    const issue = (message: string, path: (string | number)[]) => ctx.addIssue({ code: "custom", message, path });

    const evaporated = lead.pedestrian.lane === "EVAPORATED";
    if (evaporated !== (lead.status === "EVAPORE")) issue("Piéton évaporé ⇔ statut EVAPORE", ["status"]);
    if (evaporated && lead.isAccessibleInLms) issue("Un lead évaporé doit être verrouillé", ["isAccessibleInLms"]);
    if (evaporated && !lead.pedestrian.evaporatedAt) issue("evaporatedAt requis", ["pedestrian", "evaporatedAt"]);

    if (lead.suffering.active !== lead.pedestrian.sufferingBadge) {
      issue("Le badge [S] du piéton doit refléter la souffrance de la fiche", ["pedestrian", "sufferingBadge"]);
    }
    if (lead.suffering.active && (!lead.suffering.currentType || !lead.suffering.since)) {
      issue("Souffrance active : type et date requis", ["suffering"]);
    }
    if (lead.suffering.currentType === "SUR_RAPPEL" && lead.callbacks.length === 0) {
      issue("Souffrance SUR_RAPPEL sans rappel planifié", ["suffering", "currentType"]);
    }
    if (lead.suffering.currentType === "SUR_RDV" && lead.appointments.length === 0) {
      issue("Souffrance SUR_RDV sans rendez-vous", ["suffering", "currentType"]);
    }
    if (lead.suffering.currentType === "SVI" && !lead.svi) {
      issue("Souffrance SVI sur un lead hors SVI", ["suffering", "currentType"]);
    }
    if (lead.svi && lead.svi.coordinatesUnlocked !== (lead.svi.unlockedAt !== null)) {
      issue("Coordonnées débloquées ⇔ date de déblocage", ["svi", "unlockedAt"]);
    }
    if (lead.suffering.currentType === "SVI" && lead.svi?.coordinatesUnlocked) {
      issue("Souffrance SVI sur un lead déjà contacté via le SVI", ["suffering", "currentType"]);
    }
    if (lead.demand.tradeIn && !lead.tradeIn) issue("Reprise = Oui : bloc REPRISE requis", ["tradeIn"]);

    const times = lead.journal.map((e) => Date.parse(e.at));
    if (times.some((t, i) => i > 0 && t > times[i - 1]!)) {
      issue("Le journal est trié du plus récent au plus ancien", ["journal"]);
    }
  });

export type LeadState = z.infer<typeof LeadStateSchema>;
export type LeadStateInput = z.input<typeof LeadStateSchema>;

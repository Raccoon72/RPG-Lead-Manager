import { z } from "zod";
import {
  BotArchetypeSchema,
  ChannelSchema,
  FuelSchema,
  IdSchema,
  InfomediaryTypeSchema,
  IsoDateTimeSchema,
  LeadActionSchema,
  ParcSchema,
  ReceptivitySchema,
  SufferingTypeSchema,
  TimeOfDaySchema,
  UniversSchema,
  findDuplicates,
  timeToMinutes,
} from "./common";

/* -------------------------------------------------------------------------- */
/* 1. Concessions & Marques                                                   */
/* -------------------------------------------------------------------------- */

export const WeekdaySchema = z.enum(["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]);
export type Weekday = z.infer<typeof WeekdaySchema>;

export const OpeningSlotSchema = z
  .object({ open: TimeOfDaySchema, close: TimeOfDaySchema })
  .refine((s) => timeToMinutes(s.open) < timeToMinutes(s.close), {
    message: "L'heure d'ouverture doit précéder l'heure de fermeture",
  });

/**
 * Upyourleads expose 4 champs horaires par jour (matin + après-midi).
 * Tableau vide = concession fermée ce jour-là (le SLA est gelé).
 */
export const DailyHoursSchema = z
  .array(OpeningSlotSchema)
  .max(2)
  .refine(
    (slots) =>
      slots.every((s, i) => i === 0 || timeToMinutes(slots[i - 1]!.close) <= timeToMinutes(s.open)),
    { message: "Les créneaux doivent être triés et ne pas se chevaucher" },
  );

export const WeeklyHoursSchema = z.record(WeekdaySchema, DailyHoursSchema);
export type WeeklyHours = z.infer<typeof WeeklyHoursSchema>;

/** Univers listés dans l'onglet E-mily d'une concession. */
export const EmilyUniversSchema = z.enum(["NEUF", "OCCASION", "ATELIER", "AUTRE", "PERSONNALISE"]);

/**
 * Seule l'option « Pas de prise en charge » est visible sur les captures.
 * Les deux autres valeurs sont une hypothèse de modélisation.
 */
export const EmilyTakeoverSchema = z.enum(["AUCUNE", "PRISE_DE_MESSAGE", "QUALIFICATION_COMPLETE"]);

export const EmilyUniversSettingSchema = z.object({
  /** Upyourleads : « Ne pas mettre de question dans les phrases d'accroche ». */
  hookPhrase: z
    .string()
    .max(500)
    .refine((s) => !s.includes("?"), { message: "La phrase d'accroche E-MILY ne doit pas contenir de « ? »" }),
  takeover: EmilyTakeoverSchema,
});

/**
 * E-MILY : callbot de débordement de la concession. Il décroche les appels que
 * personne ne prend et crée des leads (infomédiaire de type CALLBOT_DEBORDEMENT).
 */
export const EmilySettingsSchema = z.object({
  enabled: z.boolean(),
  /** Infomédiaire CALLBOT_DEBORDEMENT auquel sont attribués les leads créés par E-MILY. */
  infomediaryId: IdSchema.nullable().default(null),
  perUnivers: z.partialRecord(EmilyUniversSchema, EmilyUniversSettingSchema),
});

export const PoolSettingsSchema = z.object({
  /** La concession utilise une piscine de leads non affectés. */
  enabled: z.boolean(),
  /**
   * Toggle réel : « Afficher les informations du véhicule pour les vendeurs
   * sur les leads non affectés ». `false` stoppe l'écrémage (cherry picking).
   */
  showVehicleInfoOnUnassignedLeads: z.boolean(),
});

export const AddressSchema = z.object({
  street: z.string().max(200),
  postalCode: z.string().regex(/^\d{5}$/),
  city: z.string().min(1),
});

export const ConcessionSchema = z.object({
  id: IdSchema,
  label: z.string().min(1),
  district: z.string().min(1),
  /** « Code point de vente (gestion des stocks) ». */
  salesPointCode: z.string().optional(),
  brands: z.array(z.string().min(1)).min(1),
  openUnivers: z.array(UniversSchema).min(1),
  address: AddressSchema,
  standardPhone: z.string().min(1),
  email: z.email(),
  welcomeMessage: z.string().default(""),
  specialOffers: z.string().default(""),
  openingHours: WeeklyHoursSchema,
  pool: PoolSettingsSchema,
  emily: EmilySettingsSchema,
});
export type Concession = z.infer<typeof ConcessionSchema>;

/* -------------------------------------------------------------------------- */
/* 2. Infomédiaires (par type) & SVI                                          */
/* -------------------------------------------------------------------------- */

export const InfomediarySchema = z.object({
  id: IdSchema,
  label: z.string().min(1),
  type: InfomediaryTypeSchema,
  defaultChannel: ChannelSchema,
  /** Vide = toutes les concessions du tenant. */
  concessionIds: z.array(IdSchema).default([]),
  /** Poids relatif dans le générateur de leads entrants. */
  trafficWeight: z.number().positive().default(1),
  /** Couleur du portail dans la « Rue des Infomédiaires ». */
  portalColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
});
export type Infomediary = z.infer<typeof InfomediarySchema>;

/**
 * SVI de mise en relation rattaché à certains infomédiaires : leurs leads arrivent
 * coordonnées masquées, et le vendeur doit appeler le numéro SVI pour joindre le
 * client et débloquer ses coordonnées.
 */
export const SviConfigSchema = z.object({
  id: IdSchema,
  label: z.string().min(1),
  /** Numéro à composer par le vendeur pour être mis en relation avec le client. */
  phoneNumber: z.string().min(1),
  /** Infomédiaires dont les leads passent par ce SVI. */
  infomediaryIds: z.array(IdSchema).min(1),
  /** Délai (minutes ouvrées) avant souffrance `SVI` si le client n'a pas été contacté via le SVI. */
  sufferingMinutes: z.number().int().positive(),
});
export type SviConfig = z.infer<typeof SviConfigSchema>;

/* -------------------------------------------------------------------------- */
/* 3. Matrice des souffrances (Univers × Infomédiaire)                        */
/* -------------------------------------------------------------------------- */

export const SufferingCellSchema = z
  .object({
    univers: UniversSchema,
    infomediaryType: InfomediaryTypeSchema,
    /** Minutes ouvrées avant le badge [S]. */
    minutesBeforeSuffering: z.number().int().positive(),
    /** Minutes ouvrées avant l'évaporation définitive (porte « Concurrence »). */
    minutesBeforeEvaporation: z.number().int().positive(),
  })
  .refine((c) => c.minutesBeforeEvaporation > c.minutesBeforeSuffering, {
    message: "L'évaporation doit survenir après le passage en souffrance",
  });

export const FollowUpThresholdsSchema = z.object({
  /** Retard toléré après l'échéance d'un rappel avant souffrance SUR_RAPPEL. */
  SUR_RAPPEL: z.number().int().positive(),
  /** Retard toléré après un RDV non qualifié avant souffrance SUR_RDV. */
  SUR_RDV: z.number().int().positive(),
  /** Délai sans retour après « Proposition envoyée » avant souffrance PROPOSITION. */
  PROPOSITION: z.number().int().positive(),
});

export const SufferingMatrixSchema = z.object({
  cells: z.array(SufferingCellSchema).min(1),
  followUpMinutes: FollowUpThresholdsSchema,
});
export type SufferingMatrix = z.infer<typeof SufferingMatrixSchema>;

/* -------------------------------------------------------------------------- */
/* 4. Parcours Donneurs d'Ordres (par univers)                                */
/* -------------------------------------------------------------------------- */

/** Champs de la fiche lead pouvant être rendus obligatoires. */
export const RequiredLeadFieldSchema = z.enum([
  "client.receptivity",
  "client.civility",
  "client.lastName",
  "client.firstName",
  "client.email",
  "client.mobilePhone",
  "client.postalCode",
  "client.consents",
  "demand.requestType",
  "demand.tradeIn",
  "demand.financing",
  "demand.testDrive",
  "demand.details",
  "wantedVehicle.stockReference",
  "wantedVehicle.brand",
  "wantedVehicle.model",
  "wantedVehicle.budgetEur",
  "tradeIn.brand",
  "tradeIn.model",
  "tradeIn.mileage",
  "tradeIn.estimateEur",
]);
export type RequiredLeadField = z.infer<typeof RequiredLeadFieldSchema>;

export const OrderGiverJourneySchema = z.object({
  univers: UniversSchema,
  /** Nom du donneur d'ordres (constructeur, groupe…). */
  orderGiver: z.string().min(1),
  requiredFields: z.array(RequiredLeadFieldSchema),
  /** VN : un essai doit être proposé (Demande d'essai renseignée). */
  requireTestDriveProposal: z.boolean(),
  /** VO : vidéo de présentation envoyée avant clôture succès. */
  requirePresentationVideo: z.boolean(),
  /** VO : formulaire de reprise envoyé si Reprise = Oui. */
  requireTradeInFormWhenTradeIn: z.boolean(),
  /** Nombre minimum de tentatives tracées avant « Clôturer en échec ». */
  minAttemptsBeforeFailure: z.number().int().min(0),
  /** Push « Créer dans … API » obligatoire avant « Clôturer en succès ». */
  requireExternalCrmPushBeforeSuccess: z.boolean(),
  externalCrmName: z.string().optional(),
});
export type OrderGiverJourney = z.infer<typeof OrderGiverJourneySchema>;
/** Nom utilisé par le moteur : parcours client mandaté par le donneur d'ordres. */
export type MandatedCustomerJourney = OrderGiverJourney;

/* -------------------------------------------------------------------------- */
/* 5. Faux parc synthétique (JAMAIS connecté ni importé)                      */
/* -------------------------------------------------------------------------- */

const ratio = z.number().min(0).max(1);

export const SyntheticStockProfileSchema = z
  .object({
    /** Garde-fou : le stock réel n'est jamais connecté. */
    connected: z.literal(false),
    seed: z.number().int(),
    vehiclesPerConcession: z.number().int().min(1).max(2000),
    parcMix: z.record(ParcSchema, ratio),
    shareWithoutLead: ratio,
    shareOver180Days: ratio,
    /** Pièges « vendu ce matin » : annonce encore en ligne, véhicule plus disponible. */
    soldThisMorningTraps: z.number().int().min(0),
    dailyCarryingCostEur: z.number().positive(),
    priceRangeEur: z.record(ParcSchema, z.tuple([z.number().positive(), z.number().positive()])),
    fuels: z.array(FuelSchema).min(1),
  })
  .superRefine((p, ctx) => {
    const total = p.parcMix.VN + p.parcMix.VD + p.parcMix.VO;
    if (Math.abs(total - 1) > 1e-6) {
      ctx.addIssue({ code: "custom", message: `parcMix doit sommer à 1 (reçu ${total})`, path: ["parcMix"] });
    }
    for (const parc of ParcSchema.options) {
      const [min, max] = p.priceRangeEur[parc];
      if (min >= max) ctx.addIssue({ code: "custom", message: `Fourchette de prix invalide (${parc})`, path: ["priceRangeEur", parc] });
    }
  });
export type SyntheticStockProfile = z.infer<typeof SyntheticStockProfileSchema>;

/* -------------------------------------------------------------------------- */
/* 6. Équipe (humains + bots IA)                                              */
/* -------------------------------------------------------------------------- */

/** Profils visibles : Vendeur, eSeller, Chef des Ventes, Directeur. */
export const TeamRoleSchema = z.enum(["VENDEUR", "ESELLER", "CHEF_DES_VENTES", "DIRECTEUR"]);
export type TeamRole = z.infer<typeof TeamRoleSchema>;

export const TeamMemberSchema = z
  .object({
    id: IdSchema,
    displayName: z.string().min(1),
    role: TeamRoleSchema,
    concessionIds: z.array(IdSchema).min(1),
    univers: z.array(UniversSchema).min(1),
    /** Vide = toutes les marques (« Toutes les marques » dans la modale de transfert). */
    brands: z.array(z.string()).default([]),
    absent: z.boolean().default(false),
    /** Jours de repos (hachurés dans le planning du vendeur). */
    restDays: z.array(WeekdaySchema).default([]),
    /** Note libre affichée sous le nom (ex. « VN/VD jeudi vendredi samedi »). */
    note: z.string().default(""),
    /** Membre joué par l'IA. */
    bot: z
      .object({
        archetype: BotArchetypeSchema,
        /** 0 = comportement corrigé par le coaching, 1 = biais maximal. */
        intensity: ratio,
      })
      .nullable()
      .default(null),
  });
export type TeamMember = z.infer<typeof TeamMemberSchema>;

/* -------------------------------------------------------------------------- */
/* Tenant complet                                                             */
/* -------------------------------------------------------------------------- */

export const TenantLifecycleSchema = z.enum(["DRAFT", "LIVE", "FROZEN", "ARCHIVED"]);

export const UpyourleadsTenantConfigSchema = z
  .object({
    schemaVersion: z.literal(1),
    slug: IdSchema,
    name: z.string().min(1),
    lifecycle: TenantLifecycleSchema,
    timezone: z.string().min(1).default("Europe/Paris"),
    concessions: z.array(ConcessionSchema).min(1),
    infomediaries: z.array(InfomediarySchema).min(1),
    svi: z.array(SviConfigSchema).default([]),
    sufferingMatrix: SufferingMatrixSchema,
    orderGiverJourneys: z.array(OrderGiverJourneySchema),
    syntheticStock: SyntheticStockProfileSchema,
    team: z.array(TeamMemberSchema).min(1),
    report: z.object({
      /** Stocké tel quel dans le preset ; à hacher côté serveur avant persistance. */
      executivePasscode: z.string().min(6),
      anonymizeExecutiveReport: z.boolean(),
    }),
    /** Hypothèses financières du Rapport Direction, saisies par le CSM. */
    roi: z
      .object({
        averageMarginPerSaleEur: z.number().positive(),
        appointmentToSaleRate: ratio,
      })
      .default({ averageMarginPerSaleEur: 1000, appointmentToSaleRate: 0.3 }),
  })
  .superRefine((cfg, ctx) => {
    const concessionIds = new Set(cfg.concessions.map((c) => c.id));
    const infomediaries = new Map(cfg.infomediaries.map((i) => [i.id, i]));

    const dupChecks: [string, string[]][] = [
      ["concessions", cfg.concessions.map((c) => c.id)],
      ["infomediaries", cfg.infomediaries.map((i) => i.id)],
      ["team", cfg.team.map((m) => m.id)],
      ["svi", cfg.svi.map((s) => s.id)],
      ["orderGiverJourneys", cfg.orderGiverJourneys.map((j) => j.univers)],
      ["sufferingMatrix", cfg.sufferingMatrix.cells.map((c) => `${c.univers}×${c.infomediaryType}`)],
    ];
    for (const [path, values] of dupChecks) {
      for (const d of findDuplicates(values)) ctx.addIssue({ code: "custom", message: `Doublon : ${d}`, path: [path] });
    }

    cfg.infomediaries.forEach((info, i) => {
      for (const cid of info.concessionIds) {
        if (!concessionIds.has(cid)) ctx.addIssue({ code: "custom", message: `Concession inconnue : ${cid}`, path: ["infomediaries", i, "concessionIds"] });
      }
    });

    const sviByInfomediary = new Map<string, string>();
    cfg.svi.forEach((svi, i) => {
      for (const infoId of svi.infomediaryIds) {
        if (!infomediaries.has(infoId)) ctx.addIssue({ code: "custom", message: `Infomédiaire inconnu : ${infoId}`, path: ["svi", i, "infomediaryIds"] });
        const other = sviByInfomediary.get(infoId);
        if (other) ctx.addIssue({ code: "custom", message: `${infoId} est déjà rattaché au SVI ${other}`, path: ["svi", i, "infomediaryIds"] });
        sviByInfomediary.set(infoId, svi.id);
      }
    });

    cfg.concessions.forEach((c, i) => {
      if (c.emily.enabled && infomediaries.get(c.emily.infomediaryId ?? "")?.type !== "CALLBOT_DEBORDEMENT") {
        ctx.addIssue({ code: "custom", message: `E-MILY actif sur ${c.id} : emily.infomediaryId doit référencer un infomédiaire CALLBOT_DEBORDEMENT`, path: ["concessions", i, "emily", "infomediaryId"] });
      }
    });

    // Chaque univers ouvert × chaque type d'infomédiaire utilisé doit avoir sa cellule.
    const openUnivers = new Set(cfg.concessions.flatMap((c) => c.openUnivers));
    const usedTypes = new Set(cfg.infomediaries.map((i) => i.type));
    const cells = new Set(cfg.sufferingMatrix.cells.map((c) => `${c.univers}×${c.infomediaryType}`));
    for (const u of openUnivers) {
      for (const t of usedTypes) {
        if (!cells.has(`${u}×${t}`)) ctx.addIssue({ code: "custom", message: `Cellule de souffrance manquante : ${u} × ${t}`, path: ["sufferingMatrix", "cells"] });
      }
    }

    cfg.team.forEach((m, i) => {
      for (const cid of m.concessionIds) {
        if (!concessionIds.has(cid)) ctx.addIssue({ code: "custom", message: `Concession inconnue : ${cid}`, path: ["team", i, "concessionIds"] });
      }
    });

    for (const c of cfg.concessions) {
      if (!cfg.team.some((m) => m.concessionIds.includes(c.id))) {
        ctx.addIssue({ code: "custom", message: `Aucun membre d'équipe pour ${c.id}`, path: ["team"] });
      }
    }
  });

export type UpyourleadsTenantConfig = z.infer<typeof UpyourleadsTenantConfigSchema>;
export type UpyourleadsTenantConfigInput = z.input<typeof UpyourleadsTenantConfigSchema>;

/* -------------------------------------------------------------------------- */
/* Télémétrie                                                                 */
/* -------------------------------------------------------------------------- */

const TelemetryBaseSchema = z.object({
  /** UUID généré côté client : clé d'idempotence. */
  eventId: z.uuid(),
  tenantSlug: IdSchema,
  cohortId: z.uuid(),
  playerId: z.uuid(),
  sessionId: z.uuid(),
  /** Numéro d'ordre dans la session, pour reconstituer la séquence. */
  seq: z.number().int().min(0),
  /** Horloge réelle du poste. */
  occurredAt: IsoDateTimeSchema,
  /** Horloge simulée du jeu (accélérée par la rue et le Vortex Temporel). */
  simulatedAt: IsoDateTimeSchema,
});

const leadRef = { leadId: z.number().int().positive() };

export const TelemetryEventSchema = z.discriminatedUnion("type", [
  TelemetryBaseSchema.extend({ type: z.literal("SESSION_STARTED"), presetId: IdSchema, role: TeamRoleSchema }),
  TelemetryBaseSchema.extend({ type: z.literal("SESSION_PAUSED"), reason: z.enum(["CLIENT_IN_HALL", "MANUAL"]) }),
  TelemetryBaseSchema.extend({ type: z.literal("SESSION_RESUMED") }),
  TelemetryBaseSchema.extend({ type: z.literal("SESSION_ENDED"), score: z.number() }),
  TelemetryBaseSchema.extend({ type: z.literal("LEAD_OPENED"), ...leadRef }),
  TelemetryBaseSchema.extend({ type: z.literal("LEAD_ACTION"), ...leadRef, action: LeadActionSchema }),
  TelemetryBaseSchema.extend({ type: z.literal("COMMENT_ADDED"), ...leadRef }),
  TelemetryBaseSchema.extend({ type: z.literal("RECEPTIVITY_SET"), ...leadRef, receptivity: ReceptivitySchema }),
  TelemetryBaseSchema.extend({ type: z.literal("CALLBACK_SCHEDULED"), ...leadRef, dueAt: IsoDateTimeSchema }),
  TelemetryBaseSchema.extend({
    type: z.literal("APPOINTMENT_SCHEDULED"),
    ...leadRef,
    at: IsoDateTimeSchema,
    appointmentType: z.enum(["SUR_PLACE", "APPEL_TELEPHONIQUE", "EN_VISIO"]),
    collision: z.boolean(),
  }),
  TelemetryBaseSchema.extend({
    type: z.literal("CALL_RESOLVED"),
    ...leadRef,
    archetypeId: IdSchema,
    postureId: z.string().nullable(),
    outcome: z.enum(["RDV", "RAPPEL", "PROPOSITION", "PERTE", "MESSAGERIE"]),
  }),
  TelemetryBaseSchema.extend({ type: z.literal("LEAD_SUFFERING"), ...leadRef, sufferingType: SufferingTypeSchema }),
  TelemetryBaseSchema.extend({ type: z.literal("LEAD_EVAPORATED"), ...leadRef, infomediaryId: IdSchema }),
  TelemetryBaseSchema.extend({
    type: z.literal("STOCK_MATCHED"),
    ...leadRef,
    vehicleId: z.string().min(1),
    daysInStock: z.number().int().min(0),
    destockingPriority: z.boolean(),
    carryingCostSavedEur: z.number().min(0),
  }),
  TelemetryBaseSchema.extend({
    type: z.literal("TEMPTATION_TAKEN"),
    temptation: z.enum(["CAFE", "COLLEGUE_BAVARD", "SMARTPHONE", "PARC_VO", "VIENNOISERIES"]),
    simulatedMinutesLost: z.number().int().min(0),
    composureDelta: z.number(),
    leadsAtRisk: z.number().int().min(0),
  }),
  TelemetryBaseSchema.extend({
    type: z.literal("JOURNEY_CHECK"),
    ...leadRef,
    univers: UniversSchema,
    attempted: z.enum(["CLOSE_SUCCESS", "CLOSE_FAILURE"]),
    passed: z.boolean(),
    missing: z.array(z.string()),
  }),
  TelemetryBaseSchema.extend({
    type: z.literal("COACHING_ACTION"),
    targetMemberId: IdSchema,
    action: z.enum(["REASSIGN", "NOTIFY", "MANAGER_NOTE", "COACH_BOT"]),
    leadId: z.number().int().positive().nullable(),
  }),
  TelemetryBaseSchema.extend({ type: z.literal("DESTOCKING_PRIORITY_SET"), vehicleId: z.string().min(1) }),
]);
export type TelemetryEvent = z.infer<typeof TelemetryEventSchema>;

export const TelemetryBatchSchema = z
  .object({
    batchId: z.uuid(),
    sentAt: IsoDateTimeSchema,
    events: z.array(TelemetryEventSchema).min(1).max(500),
  })
  .superRefine((b, ctx) => {
    for (const d of findDuplicates(b.events.map((e) => e.eventId))) {
      ctx.addIssue({ code: "custom", message: `eventId en double dans le lot : ${d}`, path: ["events"] });
    }
  });
export type TelemetryBatch = z.infer<typeof TelemetryBatchSchema>;

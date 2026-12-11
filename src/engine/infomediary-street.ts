/**
 * Rue des Infomédiaires : progression des piétons, machine à états des 5
 * souffrances, SVI de mise en relation, leads E-MILY, Salle d'Attente Sécurisée et évaporation.
 */
import type { InfomediaryType, Receptivity, SufferingType, Univers } from "../schemas/common";
import type { ContactAttempt, LeadState } from "../schemas/lead-state";
import type { Concession, SviConfig, UpyourleadsTenantConfig } from "../schemas/upyourleads-config";
import { openMinutesBetween, validateNewTask, type PlannedItem, type PlanningIssue } from "./clock-and-schedule";
import { areCoordinatesMasked, assertAccessible, degradeReceptivity, iso, isOpenLead, markHandled, withJournal } from "./lead-ops";

export { areCoordinatesMasked };

/* -------------------------------------------------------------------------- */
/* Référentiels                                                               */
/* -------------------------------------------------------------------------- */

export function concessionOf(config: UpyourleadsTenantConfig, id: string): Concession {
  const c = config.concessions.find((x) => x.id === id);
  if (!c) throw new Error(`Concession inconnue : ${id}`);
  return c;
}

export function infomediaryTypeOf(config: UpyourleadsTenantConfig, id: string): InfomediaryType {
  const i = config.infomediaries.find((x) => x.id === id);
  if (!i) throw new Error(`Infomédiaire inconnu : ${id}`);
  return i.type;
}

export function sufferingCell(config: UpyourleadsTenantConfig, univers: Univers, type: InfomediaryType) {
  const cell = config.sufferingMatrix.cells.find((c) => c.univers === univers && c.infomediaryType === type);
  if (!cell) throw new Error(`Cellule de souffrance absente : ${univers} × ${type}`);
  return cell;
}

function cellOf(config: UpyourleadsTenantConfig, lead: LeadState) {
  return sufferingCell(config, lead.client.univers, infomediaryTypeOf(config, lead.pedestrian.portalInfomediaryId));
}

/** SVI de mise en relation auquel l'infomédiaire est rattaché, s'il y en a un. */
export function sviOf(config: UpyourleadsTenantConfig, infomediaryId: string): SviConfig | null {
  return config.svi.find((s) => s.infomediaryIds.includes(infomediaryId)) ?? null;
}

function sviById(config: UpyourleadsTenantConfig, sviId: string): SviConfig {
  const svi = config.svi.find((s) => s.id === sviId);
  if (!svi) throw new Error(`SVI inconnu : ${sviId}`);
  return svi;
}

/* -------------------------------------------------------------------------- */
/* Machine à états des souffrances                                            */
/* -------------------------------------------------------------------------- */

type SufferingNode = SufferingType | "NONE";

/**
 * Transitions autorisées : depuis « pas de souffrance » vers l'un des 5 types ;
 * depuis un type actif, uniquement vers sa résolution. Un lead ne change donc
 * jamais de type de souffrance sans avoir été traité entre-temps.
 */
export const SUFFERING_TRANSITIONS: Readonly<Record<SufferingNode, readonly SufferingNode[]>> = {
  NONE: ["CLASSIQUE", "SVI", "SUR_RAPPEL", "SUR_RDV", "PROPOSITION"],
  CLASSIQUE: ["NONE"],
  SVI: ["NONE"],
  SUR_RAPPEL: ["NONE"],
  SUR_RDV: ["NONE"],
  PROPOSITION: ["NONE"],
};

export function transitionSuffering(state: LeadState["suffering"], next: SufferingType | null, atMs: number): LeadState["suffering"] {
  const from: SufferingNode = state.active && state.currentType ? state.currentType : "NONE";
  const to: SufferingNode = next ?? "NONE";
  if (from === to) return state;
  if (!SUFFERING_TRANSITIONS[from].includes(to)) throw new Error(`Transition de souffrance interdite : ${from} → ${to}`);
  if (to === "NONE") return { ...state, active: false, currentType: null, since: null };
  const at = iso(atMs);
  return { active: true, currentType: to, since: at, history: [...state.history, { type: to, at }] };
}

/** Facteur de ralentissement appliqué quand E-MILY a intercepté l'appel. */
export const EMILY_SLOWDOWN = 0.5;

/** Type de souffrance que la situation du lead justifie à `nowMs` (sans tenir compte de l'état courant). */
export function detectSuffering(lead: LeadState, config: UpyourleadsTenantConfig, nowMs: number): SufferingType | null {
  if (!isOpenLead(lead)) return null;
  const hours = concessionOf(config, lead.concessionId).openingHours;
  const tz = config.timezone;
  const since = (isoTime: string) => openMinutesBetween(hours, Date.parse(isoTime), nowMs, tz);
  const follow = config.sufferingMatrix.followUpMinutes;

  // Coordonnées encore masquées : seul un contact via le SVI fait sortir de cette souffrance.
  if (lead.svi && !lead.svi.coordinatesUnlocked && since(lead.receivedAt) >= sviById(config, lead.svi.sviId).sufferingMinutes) return "SVI";
  if (lead.appointments.some((a) => a.status === "PLANIFIE" && Date.parse(a.at) <= nowMs && since(a.at) >= follow.SUR_RDV)) return "SUR_RDV";
  if (lead.callbacks.some((c) => c.status === "PLANIFIE" && Date.parse(c.dueAt) <= nowMs && since(c.dueAt) >= follow.SUR_RAPPEL)) {
    return "SUR_RAPPEL";
  }
  if (lead.status === "EN_ATTENTE_RETOUR_PROPOSITION") {
    const sent = lead.journal.find((e) => e.kind === "PROPOSAL_SENT");
    if (sent && since(sent.at) >= follow.PROPOSITION) return "PROPOSITION";
  }
  // Un lead aux coordonnées masquées relève de la souffrance SVI, pas de la souffrance classique.
  if (!lead.firstHandledAt && !areCoordinatesMasked(lead) && since(lead.receivedAt) >= cellOf(config, lead).minutesBeforeSuffering) return "CLASSIQUE";
  return null;
}

/* -------------------------------------------------------------------------- */
/* Tick de la rue                                                             */
/* -------------------------------------------------------------------------- */

export type StreetEvent =
  | { type: "SUFFERING_STARTED"; leadId: number; sufferingType: SufferingType }
  | { type: "RELEASED_FROM_WAITING_ROOM"; leadId: number }
  | { type: "EVAPORATED"; leadId: number; infomediaryId: string };

export interface StreetTickInput {
  config: UpyourleadsTenantConfig;
  fromMs: number;
  toMs: number;
  /** Fiches ouvertes à l'écran : leur piéton est à l'arrêt. */
  openLeadIds?: ReadonlySet<number>;
}

function laneFor(progress: number, sufferingRatio: number, suffering: boolean): "GREEN" | "ORANGE" | "RED" {
  if (suffering || progress >= sufferingRatio) return "RED";
  return progress < sufferingRatio / 2 ? "GREEN" : "ORANGE";
}

export function tickLead(lead: LeadState, input: StreetTickInput, events: StreetEvent[]): LeadState {
  if (!isOpenLead(lead)) return lead;
  const { config, fromMs, toMs } = input;
  const cell = cellOf(config, lead);
  const hours = concessionOf(config, lead.concessionId).openingHours;
  let next = lead;
  let pedestrian = { ...lead.pedestrian };

  const waitingUntil = pedestrian.waitingRoomUntil ? Date.parse(pedestrian.waitingRoomUntil) : null;
  if (waitingUntil !== null && waitingUntil > toMs) {
    pedestrian.lane = "WAITING_ROOM";
  } else {
    let moveFrom = fromMs;
    if (waitingUntil !== null) {
      pedestrian.waitingRoomUntil = null;
      moveFrom = Math.max(fromMs, waitingUntil);
      events.push({ type: "RELEASED_FROM_WAITING_ROOM", leadId: lead.id });
    }
    if (!input.openLeadIds?.has(lead.id)) {
      const factor = lead.emily ? EMILY_SLOWDOWN : 1;
      const delta = (openMinutesBetween(hours, moveFrom, toMs, config.timezone) * factor) / cell.minutesBeforeEvaporation;
      pedestrian.progress = Math.min(1, pedestrian.progress + delta);
    }
  }

  // Souffrance : déclenchée par le tick, résolue uniquement par une action.
  const detected = detectSuffering({ ...next, pedestrian }, config, toMs);
  if (detected && !next.suffering.active) {
    next = { ...next, suffering: transitionSuffering(next.suffering, detected, toMs) };
    next = withJournal(next, { at: iso(toMs), actor: { kind: "SYSTEM" }, kind: "LEAD_SUFFERING", title: "LEAD EN SOUFFRANCE", comment: "Le lead est tombé en souffrance, merci de rappeler le lead", suffering: true });
    events.push({ type: "SUFFERING_STARTED", leadId: lead.id, sufferingType: detected });
  }
  pedestrian.sufferingBadge = next.suffering.active;

  if (pedestrian.progress >= 1) {
    pedestrian = { ...pedestrian, lane: "EVAPORATED", evaporatedAt: iso(toMs), waitingRoomUntil: null };
    next = withJournal({ ...next, pedestrian }, { at: iso(toMs), actor: { kind: "SYSTEM" }, kind: "EVAPORATED", title: "LEAD PARTI CHEZ LA CONCURRENCE", comment: null, suffering: next.suffering.active });
    events.push({ type: "EVAPORATED", leadId: lead.id, infomediaryId: lead.pedestrian.portalInfomediaryId });
    return { ...next, status: "EVAPORE", isAccessibleInLms: false };
  }
  if (pedestrian.waitingRoomUntil === null) {
    pedestrian.lane = laneFor(pedestrian.progress, cell.minutesBeforeSuffering / cell.minutesBeforeEvaporation, next.suffering.active);
  }
  return { ...next, pedestrian };
}

export function tickStreet(leads: readonly LeadState[], input: StreetTickInput): { leads: LeadState[]; events: StreetEvent[] } {
  const events: StreetEvent[] = [];
  return { leads: leads.map((l) => tickLead(l, input, events)), events };
}

export function countLeadsAtRisk(leads: readonly LeadState[]): number {
  return leads.filter((l) => isOpenLead(l) && (l.pedestrian.lane === "ORANGE" || l.pedestrian.lane === "RED")).length;
}

/* -------------------------------------------------------------------------- */
/* Actions du joueur qui agissent sur la rue                                  */
/* -------------------------------------------------------------------------- */

export type ContactAttemptInput = Omit<ContactAttempt, "viaSvi"> & { viaSvi?: boolean };

/**
 * Appel, SMS, email… : prise en charge ; résout la souffrance CLASSIQUE.
 * Lead aux coordonnées masquées : seul un appel via le SVI est possible, et seul
 * un appel abouti (JOINT) débloque les coordonnées et résout la souffrance SVI.
 */
export function recordContactAttempt(lead: LeadState, input: ContactAttemptInput, memberId: string): LeadState {
  assertAccessible(lead);
  const attempt: ContactAttempt = { ...input, viaSvi: input.viaSvi ?? false };
  if (attempt.viaSvi && (!lead.svi || attempt.channel !== "APPEL")) throw new Error("Contact via SVI : réservé aux appels sur un lead rattaché à un SVI");
  if (!attempt.viaSvi && areCoordinatesMasked(lead)) throw new Error("Coordonnées masquées : contactez le client via le SVI");
  const at = Date.parse(attempt.at);
  let next = markHandled({ ...lead, contactAttempts: [...lead.contactAttempts, attempt] }, at);
  const unlocked = attempt.viaSvi && attempt.outcome === "JOINT" && areCoordinatesMasked(lead);
  if (unlocked) next = { ...next, svi: { ...next.svi!, coordinatesUnlocked: true, unlockedAt: attempt.at } };
  const resolves = next.suffering.currentType === "CLASSIQUE" || (next.suffering.currentType === "SVI" && unlocked);
  if (resolves) {
    next = { ...next, suffering: transitionSuffering(next.suffering, null, at), pedestrian: { ...next.pedestrian, sufferingBadge: false } };
  }
  const title = attempt.viaSvi ? "APPEL VIA LE SVI" : `TENTATIVE DE CONTACT (${attempt.channel})`;
  const comment = unlocked ? `${attempt.outcome} : coordonnées débloquées` : attempt.outcome;
  return withJournal(next, { at: attempt.at, actor: { kind: "USER", memberId }, kind: "CALL_ATTEMPT", title, comment, suffering: false });
}

export interface FutureTaskInput {
  kind: "CALLBACK" | "APPOINTMENT";
  id: string;
  dueMs: number;
  memberId: string;
  comment: string;
  durationMinutes?: number;
  appointmentType?: "SUR_PLACE" | "APPEL_TELEPHONIQUE" | "EN_VISIO";
}

export interface FutureTaskResult {
  lead: LeadState;
  issues: PlanningIssue[];
  /** Vrai si le client est parti en Salle d'Attente Sécurisée. */
  secured: boolean;
}

/**
 * Pose un Rappel ou un RDV. S'il est futur et valide (jour ouvert, pas de repos,
 * pas de collision), le piéton entre en Salle d'Attente et la souffrance est résolue.
 */
export function scheduleFutureTask(
  lead: LeadState,
  task: FutureTaskInput,
  ctx: { config: UpyourleadsTenantConfig; nowMs: number; existingPlanning?: readonly PlannedItem[] },
): FutureTaskResult {
  assertAccessible(lead);
  const { config, nowMs } = ctx;
  const planned: PlannedItem = {
    id: task.id,
    kind: task.kind,
    leadId: lead.id,
    memberId: task.memberId,
    concessionId: lead.concessionId,
    startMs: task.dueMs,
    durationMinutes: task.durationMinutes ?? 0,
    appointmentType: task.appointmentType,
  };
  const issues = validateNewTask(planned, ctx.existingPlanning ?? [], {
    hoursByConcession: Object.fromEntries(config.concessions.map((c) => [c.id, c.openingHours])),
    restDaysByMember: Object.fromEntries(config.team.map((m) => [m.id, m.restDays])),
    tz: config.timezone,
    nowMs,
  });
  const due = iso(task.dueMs);
  let next = markHandled(lead, nowMs);
  // Les rappels échus non tenus sont marqués dépassés.
  next = { ...next, callbacks: next.callbacks.map((c) => (c.status === "PLANIFIE" && Date.parse(c.dueAt) <= nowMs ? { ...c, status: "DEPASSE" as const } : c)) };
  if (task.kind === "CALLBACK") {
    next = { ...next, status: "A_RAPPELER_PAR_LE_VENDEUR", callbacks: [...next.callbacks, { id: task.id, dueAt: due, comment: task.comment, createdBy: task.memberId, status: "PLANIFIE" }] };
  } else {
    next = {
      ...next,
      status: "RENDEZ_VOUS_A_CONFIRMER",
      appointments: [
        ...next.appointments,
        { id: task.id, at: due, type: task.appointmentType ?? "SUR_PLACE", durationMinutes: task.durationMinutes ?? 60, comment: task.comment, createdBy: task.memberId, confirmed: false, status: "PLANIFIE" },
      ],
    };
  }
  next = withJournal(next, {
    at: iso(nowMs),
    actor: { kind: "USER", memberId: task.memberId },
    kind: task.kind === "CALLBACK" ? "CALLBACK_PLANNED" : "APPOINTMENT_PLANNED",
    title: task.kind === "CALLBACK" ? "PLANIFICATION D'UN RAPPEL" : "PLANIFICATION D'UN RENDEZ-VOUS",
    comment: task.comment || null,
    suffering: false,
  });
  const secured = issues.length === 0;
  if (secured) {
    next = {
      ...next,
      suffering: transitionSuffering(next.suffering, null, nowMs),
      pedestrian: { ...next.pedestrian, lane: "WAITING_ROOM", waitingRoomUntil: due, sufferingBadge: false },
    };
  }
  return { lead: next, issues, secured };
}

/* -------------------------------------------------------------------------- */
/* SVI de mise en relation                                                    */
/* -------------------------------------------------------------------------- */

/** Bloc SVI d'un nouveau lead : coordonnées masquées si l'infomédiaire passe par un SVI. */
export function initialSviState(config: UpyourleadsTenantConfig, infomediaryId: string): LeadState["svi"] {
  const svi = sviOf(config, infomediaryId);
  return svi ? { sviId: svi.id, coordinatesUnlocked: false, unlockedAt: null } : null;
}

/** Fiche client telle que le vendeur la voit : sans coordonnées tant que le SVI n'a pas été utilisé. */
export function visibleClient(lead: LeadState): LeadState["client"] {
  if (!areCoordinatesMasked(lead)) return lead.client;
  return { ...lead.client, email: null, landlinePhone: null, mobilePhone: null, address: "", addressComplement: "" };
}

/* -------------------------------------------------------------------------- */
/* E-MILY : callbot de débordement                                            */
/* -------------------------------------------------------------------------- */

const EMILY_KEY: Record<Univers, "NEUF" | "OCCASION" | "ATELIER" | "AUTRE" | "PERSONNALISE"> = {
  VN: "NEUF",
  VO: "OCCASION",
  ATELIER: "ATELIER",
  AUTRE: "AUTRE",
  // Hypothèse : l'univers Pro (multi-projet) correspond à la ligne « Personnalisé ».
  PRO: "PERSONNALISE",
};

export interface EmilyOutcome {
  takesCall: boolean;
  qualified: boolean;
  /** Phrase d'accroche contenant « ? » : le client est mal accueilli. */
  receptivityPenalty: boolean;
}

/** Ce que fait E-MILY d'un appel que personne n'a décroché, selon le réglage de l'univers. */
export function emilyTakeover(concession: Concession, univers: Univers): EmilyOutcome {
  const setting = concession.emily.perUnivers[EMILY_KEY[univers]];
  if (!concession.emily.enabled || !setting || setting.takeover === "AUCUNE") {
    return { takesCall: false, qualified: false, receptivityPenalty: false };
  }
  return {
    takesCall: true,
    qualified: setting.takeover === "QUALIFICATION_COMPLETE",
    receptivityPenalty: setting.hookPhrase.includes("?"),
  };
}

export interface MissedCallInput {
  id: number;
  concessionId: string;
  univers: Univers;
  nowMs: number;
  callerPhone: string;
  campaignNumber: number;
}

/**
 * Appel non décroché en concession : E-MILY le prend (selon son réglage) et crée un
 * lead de l'infomédiaire E-MILY, à traiter ensuite par les vendeurs. `null` si
 * E-MILY ne prend pas l'appel (il est perdu).
 */
export function createEmilyLead(config: UpyourleadsTenantConfig, call: MissedCallInput): LeadState | null {
  const concession = concessionOf(config, call.concessionId);
  if (!concession.openUnivers.includes(call.univers)) throw new Error(`Univers ${call.univers} fermé sur ${concession.id}`);
  const emily = emilyTakeover(concession, call.univers);
  if (!emily.takesCall) return null;
  // Garanti par le schéma dès qu'E-MILY est actif.
  const infomediaryId = concession.emily.infomediaryId!;
  let receptivity: Receptivity = emily.qualified ? "WARM" : "NC";
  if (emily.receptivityPenalty) receptivity = degradeReceptivity(receptivity);
  const at = iso(call.nowMs);
  const label = config.infomediaries.find((i) => i.id === infomediaryId)!.label;
  return {
    id: call.id,
    status: "A_TRAITER_EN_CONCESSION",
    concessionId: concession.id,
    assignedMemberId: null,
    channel: "TELEPHONE",
    receivedAt: at,
    firstHandledAt: null,
    sufferingDeadlineAt: null,
    evaporationDeadlineAt: null,
    client: {
      univers: call.univers,
      receptivity,
      customerType: "PARTICULIER",
      civility: "NC",
      lastName: "",
      firstName: "",
      birthDate: null,
      email: null,
      landlinePhone: null,
      mobilePhone: call.callerPhone,
      preferredContact: "TELEPHONE",
      address: "",
      addressComplement: "",
      postalCode: "",
      city: "",
      source: "",
      subject: "Appel non décroché en concession",
      note: "",
      consents: { telephone: "NON_RENSEIGNE", email: "NON_RENSEIGNE", sms: "NON_RENSEIGNE", courrier: "NON_RENSEIGNE" },
      dataRetentionOptOut: false,
    },
    campaign: { label: `APPELS ${label}`.toUpperCase(), campaignNumber: call.campaignNumber, infomediaryId },
    journal: [
      { id: `${call.id}-2`, at, statusAtTime: "A_TRAITER_EN_CONCESSION", actor: { kind: "EMILY" }, kind: "EMILY_INTERCEPTION", title: "APPEL PRIS EN CHARGE PAR E-MILY", comment: emily.qualified ? "Pré-qualification réalisée" : "Message pris", suffering: false },
      { id: `${call.id}-1`, at, statusAtTime: "A_TRAITER_EN_CONCESSION", actor: { kind: "SYSTEM" }, kind: "LEAD_CREATED", title: "LEAD E-MILY : APPEL NON DÉCROCHÉ", comment: null, suffering: false },
    ],
    demand: { requestType: null, tradeIn: false, financing: false, saleToDealer: false, testDriveRequest: false, urgent: false, details: "" },
    wantedVehicle: {
      type: null, stockReference: null, registration: null, brand: null, model: "", trim: "", fuel: null, gearbox: null, mileage: null, options: "", accessories: "",
      color: "", desiredDelay: null, firstRegistrationDate: null, budgetEur: null, vin: null, sourceUrl: "", adReference: "", extraInfo: "", otherRequests: "",
    },
    tradeIn: null,
    callbacks: [],
    appointments: [],
    contactAttempts: [],
    externalCrmPush: null,
    svi: initialSviState(config, infomediaryId),
    emily: { qualified: emily.qualified, summary: emily.qualified ? `Projet ${call.univers}, rappel souhaité` : "" },
    suffering: { active: false, currentType: null, since: null, history: [] },
    pedestrian: { portalInfomediaryId: infomediaryId, lane: "GREEN", progress: 0, sufferingBadge: false, enteredStreetAt: at, waitingRoomUntil: null, evaporatedAt: null },
    isAccessibleInLms: true,
  };
}

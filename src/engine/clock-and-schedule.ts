/**
 * Horloge simulée et calendrier d'ouverture des concessions.
 *
 * Convention : un « instant » est un nombre de ms depuis l'epoch (UTC).
 * Les horaires d'ouverture sont exprimés en heure murale du fuseau du tenant ;
 * la conversion passe par `Intl.DateTimeFormat` (builtin JS, pas d'API DOM).
 * Une « heure murale » (wall) est encodée comme un instant UTC dont les champs
 * UTC valent l'heure locale (pratique pour calculer jour et minute).
 */
import type { WeeklyHours, Weekday } from "../schemas/upyourleads-config";

export const MINUTE_MS = 60_000;
export const DAY_MS = 86_400_000;
const WEEKDAYS: readonly Weekday[] = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];

/* -------------------------------------------------------------------------- */
/* Fuseau horaire                                                             */
/* -------------------------------------------------------------------------- */

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    formatters.set(tz, f);
  }
  return f;
}

/** Décalage (minutes) entre l'heure murale du fuseau et UTC à cet instant. */
export function tzOffsetMinutes(instantMs: number, tz: string): number {
  const parts: Record<string, number> = {};
  for (const p of formatter(tz).formatToParts(new Date(instantMs))) {
    if (p.type !== "literal") parts[p.type] = Number(p.value);
  }
  const asUtc = Date.UTC(parts.year!, parts.month! - 1, parts.day!, parts.hour!, parts.minute!, parts.second!);
  return Math.round((asUtc - Math.floor(instantMs / 1000) * 1000) / MINUTE_MS);
}

export function toWall(instantMs: number, tz: string): number {
  return instantMs + tzOffsetMinutes(instantMs, tz) * MINUTE_MS;
}

export function fromWall(wallMs: number, tz: string): number {
  const guess = wallMs - tzOffsetMinutes(wallMs, tz) * MINUTE_MS;
  return wallMs - tzOffsetMinutes(guess, tz) * MINUTE_MS;
}

export function weekdayOfWall(wallMs: number): Weekday {
  return WEEKDAYS[new Date(wallMs).getUTCDay()]!;
}

export function weekdayAt(instantMs: number, tz: string): Weekday {
  return weekdayOfWall(toWall(instantMs, tz));
}

/** "HH:MM" garanti par TimeOfDaySchema. */
function parseHm(hm: string): number {
  return (Number(hm.slice(0, 2)) * 60 + Number(hm.slice(3, 5))) * MINUTE_MS;
}

/** Créneaux d'ouverture (en ms murales) du jour qui commence à `dayStartWall`. */
function slotsOfDay(hours: WeeklyHours, dayStartWall: number): [number, number][] {
  return hours[weekdayOfWall(dayStartWall)].map((s) => [dayStartWall + parseHm(s.open), dayStartWall + parseHm(s.close)]);
}

function hasAnyOpening(hours: WeeklyHours): boolean {
  return Object.values(hours).some((d) => d.length > 0);
}

/* -------------------------------------------------------------------------- */
/* Horaires d'ouverture                                                       */
/* -------------------------------------------------------------------------- */

export function isOpenAt(hours: WeeklyHours, instantMs: number, tz: string): boolean {
  const wall = toWall(instantMs, tz);
  const dayStart = Math.floor(wall / DAY_MS) * DAY_MS;
  return slotsOfDay(hours, dayStart).some(([a, b]) => wall >= a && wall < b);
}

export function isClosedDay(hours: WeeklyHours, instantMs: number, tz: string): boolean {
  return hours[weekdayAt(instantMs, tz)].length === 0;
}

/** Minutes ouvrées entre deux instants : le chrono de souffrance est gelé hors horaires. */
export function openMinutesBetween(hours: WeeklyHours, fromMs: number, toMs: number, tz: string): number {
  if (toMs <= fromMs) return 0;
  const wf = toWall(fromMs, tz);
  const wt = toWall(toMs, tz);
  let total = 0;
  for (let day = Math.floor(wf / DAY_MS) * DAY_MS; day < wt; day += DAY_MS) {
    for (const [a, b] of slotsOfDay(hours, day)) {
      const start = Math.max(a, wf);
      const end = Math.min(b, wt);
      if (end > start) total += end - start;
    }
  }
  return total / MINUTE_MS;
}

/** Instant où `minutes` minutes ouvrées se seront écoulées depuis `fromMs` ; null si jamais ouvert. */
export function addOpenMinutes(hours: WeeklyHours, fromMs: number, minutes: number, tz: string): number | null {
  if (minutes <= 0) return fromMs;
  if (!hasAnyOpening(hours)) return null;
  const wf = toWall(fromMs, tz);
  let remaining = minutes * MINUTE_MS;
  for (let day = Math.floor(wf / DAY_MS) * DAY_MS; ; day += DAY_MS) {
    for (const [a, b] of slotsOfDay(hours, day)) {
      const start = Math.max(a, wf);
      if (b <= start) continue;
      if (remaining <= b - start) return fromWall(start + remaining, tz);
      remaining -= b - start;
    }
  }
}

/** Prochaine ouverture (l'instant lui-même s'il est ouvert) ; null si jamais ouvert. */
export function nextOpeningAt(hours: WeeklyHours, instantMs: number, tz: string): number | null {
  if (isOpenAt(hours, instantMs, tz)) return instantMs;
  return firstSlotStartAfter(hours, toWall(instantMs, tz), tz);
}

/** Première ouverture d'un jour postérieur au jour mural courant (saut de nuit). */
export function nextDayOpeningAt(hours: WeeklyHours, instantMs: number, tz: string): number | null {
  const tomorrow = Math.floor(toWall(instantMs, tz) / DAY_MS) * DAY_MS + DAY_MS;
  return firstSlotStartAfter(hours, tomorrow - 1, tz);
}

function firstSlotStartAfter(hours: WeeklyHours, wall: number, tz: string): number | null {
  if (!hasAnyOpening(hours)) return null;
  for (let day = Math.floor(wall / DAY_MS) * DAY_MS; ; day += DAY_MS) {
    for (const [a] of slotsOfDay(hours, day)) {
      if (a > wall) return fromWall(a, tz);
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Horloge simulée                                                            */
/* -------------------------------------------------------------------------- */

export interface SimClock {
  readonly nowMs: number;
  readonly paused: boolean;
  /** Minutes simulées par seconde réelle. */
  readonly minutesPerRealSecond: number;
}

export function createClock(startMs: number, minutesPerRealSecond = 1): SimClock {
  if (!(minutesPerRealSecond > 0)) throw new Error("La vitesse de l'horloge doit être positive");
  return { nowMs: startMs, paused: false, minutesPerRealSecond };
}

/** Fait avancer l'horloge du temps réel écoulé (sans effet si en pause). */
export function tickClock(clock: SimClock, realElapsedMs: number): SimClock {
  if (clock.paused || realElapsedMs <= 0) return clock;
  return { ...clock, nowMs: clock.nowMs + (realElapsedMs / 1000) * clock.minutesPerRealSecond * MINUTE_MS };
}

export function pauseClock(clock: SimClock): SimClock {
  return clock.paused ? clock : { ...clock, paused: true };
}

export function resumeClock(clock: SimClock): SimClock {
  return clock.paused ? { ...clock, paused: false } : clock;
}

export function setClockSpeed(clock: SimClock, minutesPerRealSecond: number): SimClock {
  if (!(minutesPerRealSecond > 0)) throw new Error("La vitesse de l'horloge doit être positive");
  return { ...clock, minutesPerRealSecond };
}

/** Saut de minutes simulées (Vortex Temporel), même en pause. */
export function advanceClock(clock: SimClock, simulatedMinutes: number): SimClock {
  if (simulatedMinutes < 0) throw new Error("On ne remonte pas le temps");
  return { ...clock, nowMs: clock.nowMs + simulatedMinutes * MINUTE_MS };
}

/* -------------------------------------------------------------------------- */
/* Saut de nuit                                                               */
/* -------------------------------------------------------------------------- */

export interface LeadTasksView {
  id: number;
  status: string;
  isAccessibleInLms: boolean;
  callbacks: readonly { dueAt: string; status: string }[];
  appointments: readonly { at: string; status: string }[];
}

const CLOSED = new Set(["CLOS_SUCCES", "CLOS_ECHEC", "EVAPORE"]);

export function hasFutureTask(lead: LeadTasksView, afterMs: number): boolean {
  return (
    lead.callbacks.some((c) => c.status === "PLANIFIE" && Date.parse(c.dueAt) > afterMs) ||
    lead.appointments.some((a) => a.status === "PLANIFIE" && Date.parse(a.at) > afterMs)
  );
}

export interface NightJumpResult {
  clock: SimClock;
  fromMs: number;
  toMs: number;
  /** Fiches ouvertes laissées sans tâche future au moment de partir. */
  penalizedLeadIds: number[];
}

/**
 * Passe à la première ouverture d'un jour suivant, toutes concessions confondues
 * (vendredi soir → samedi, samedi soir → lundi si dimanche fermé).
 */
export function nightJump(
  clock: SimClock,
  hoursByConcession: Readonly<Record<string, WeeklyHours>>,
  leads: readonly LeadTasksView[],
  tz: string,
): NightJumpResult {
  const candidates = Object.values(hoursByConcession)
    .map((h) => nextDayOpeningAt(h, clock.nowMs, tz))
    .filter((t): t is number => t !== null);
  if (candidates.length === 0) throw new Error("Aucune concession n'ouvre jamais : saut de nuit impossible");
  const toMs = Math.min(...candidates);
  const penalizedLeadIds = leads
    .filter((l) => l.isAccessibleInLms && !CLOSED.has(l.status) && !hasFutureTask(l, toMs))
    .map((l) => l.id);
  return { clock: { ...clock, nowMs: toMs }, fromMs: clock.nowMs, toMs, penalizedLeadIds };
}

/* -------------------------------------------------------------------------- */
/* Planning : collisions et jours interdits                                   */
/* -------------------------------------------------------------------------- */

export interface PlannedItem {
  id: string;
  kind: "APPOINTMENT" | "CALLBACK";
  leadId: number;
  memberId: string;
  concessionId: string;
  startMs: number;
  durationMinutes: number;
  appointmentType?: "SUR_PLACE" | "APPEL_TELEPHONIQUE" | "EN_VISIO";
}

export type PlanningIssue =
  | { code: "COLLISION"; itemIds: [string, string] }
  | { code: "CLOSED_DAY"; itemId: string }
  | { code: "OUTSIDE_OPENING_HOURS"; itemId: string }
  | { code: "SELLER_REST_DAY"; itemId: string }
  | { code: "IN_THE_PAST"; itemId: string }
  | { code: "UNKNOWN_CONCESSION"; itemId: string };

export interface PlanningContext {
  hoursByConcession: Readonly<Record<string, WeeklyHours>>;
  restDaysByMember: Readonly<Record<string, readonly Weekday[]>>;
  tz: string;
  nowMs?: number;
}

function itemIssues(item: PlannedItem, ctx: PlanningContext): PlanningIssue[] {
  const hours = ctx.hoursByConcession[item.concessionId];
  if (!hours) return [{ code: "UNKNOWN_CONCESSION", itemId: item.id }];
  const issues: PlanningIssue[] = [];
  if (ctx.nowMs !== undefined && item.startMs <= ctx.nowMs) issues.push({ code: "IN_THE_PAST", itemId: item.id });
  if (isClosedDay(hours, item.startMs, ctx.tz)) issues.push({ code: "CLOSED_DAY", itemId: item.id });
  else if (!isOpenAt(hours, item.startMs, ctx.tz)) issues.push({ code: "OUTSIDE_OPENING_HOURS", itemId: item.id });
  if (ctx.restDaysByMember[item.memberId]?.includes(weekdayAt(item.startMs, ctx.tz))) {
    issues.push({ code: "SELLER_REST_DAY", itemId: item.id });
  }
  return issues;
}

function isOnSite(i: PlannedItem): boolean {
  return i.kind === "APPOINTMENT" && i.appointmentType === "SUR_PLACE";
}

function overlaps(a: PlannedItem, b: PlannedItem): boolean {
  const aEnd = a.startMs + a.durationMinutes * MINUTE_MS;
  const bEnd = b.startMs + b.durationMinutes * MINUTE_MS;
  return a.startMs < bEnd && b.startMs < aEnd;
}

/** Tous les problèmes du planning : jours fermés, repos, hors horaires, collisions « Sur place ». */
export function detectPlanningIssues(items: readonly PlannedItem[], ctx: PlanningContext): PlanningIssue[] {
  const issues = items.flatMap((i) => itemIssues(i, ctx));
  const onSite = items.filter(isOnSite);
  for (let i = 0; i < onSite.length; i++) {
    for (let j = i + 1; j < onSite.length; j++) {
      const a = onSite[i]!;
      const b = onSite[j]!;
      if (a.memberId === b.memberId && overlaps(a, b)) issues.push({ code: "COLLISION", itemIds: [a.id, b.id] });
    }
  }
  return issues;
}

/** Valide une nouvelle tâche contre le planning existant (pour la Salle d'Attente). */
export function validateNewTask(candidate: PlannedItem, existing: readonly PlannedItem[], ctx: PlanningContext): PlanningIssue[] {
  return detectPlanningIssues([candidate, ...existing.filter((e) => e.memberId === candidate.memberId)], ctx).filter((issue) =>
    "itemId" in issue ? issue.itemId === candidate.id : issue.itemIds.includes(candidate.id),
  );
}

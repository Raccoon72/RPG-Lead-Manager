import { describe, expect, it } from "vitest";
import {
  addOpenMinutes,
  advanceClock,
  createClock,
  detectPlanningIssues,
  fromWall,
  hasFutureTask,
  isClosedDay,
  isOpenAt,
  nextDayOpeningAt,
  nextOpeningAt,
  nightJump,
  openMinutesBetween,
  pauseClock,
  resumeClock,
  setClockSpeed,
  tickClock,
  toWall,
  tzOffsetMinutes,
  validateNewTask,
  weekdayAt,
  type PlannedItem,
  type PlanningContext,
} from "../clock-and-schedule";
import type { WeeklyHours } from "../../schemas/upyourleads-config";
import { HOURS, TZ, lead, t } from "./fixtures";

const CLOSED: WeeklyHours = { MON: [], TUE: [], WED: [], THU: [], FRI: [], SAT: [], SUN: [] };

describe("fuseau horaire", () => {
  it("gère l'heure d'hiver et l'heure d'été (29/03/2026)", () => {
    expect(tzOffsetMinutes(t("2026-03-10T10:00:00Z"), TZ)).toBe(60);
    expect(tzOffsetMinutes(t("2026-03-30T10:00:00Z"), TZ)).toBe(120);
    const instant = t("2026-03-30T09:00:00+02:00");
    expect(fromWall(toWall(instant, TZ), TZ)).toBe(instant);
  });

  it("donne le jour de la semaine local", () => {
    expect(weekdayAt(t("2026-03-13T23:30:00+01:00"), TZ)).toBe("FRI");
    expect(weekdayAt(t("2026-03-13T23:30:00Z"), TZ)).toBe("SAT");
  });
});

describe("horaires d'ouverture", () => {
  it("ouvert 9-12 et 14-19, fermé à midi et le dimanche", () => {
    expect(isOpenAt(HOURS, t("2026-03-10T10:00:00+01:00"), TZ)).toBe(true);
    expect(isOpenAt(HOURS, t("2026-03-10T12:30:00+01:00"), TZ)).toBe(false);
    expect(isOpenAt(HOURS, t("2026-03-10T19:00:00+01:00"), TZ)).toBe(false);
    expect(isClosedDay(HOURS, t("2026-03-15T10:00:00+01:00"), TZ)).toBe(true);
  });

  it("gèle le chrono hors ouverture", () => {
    expect(openMinutesBetween(HOURS, t("2026-03-10T11:00:00+01:00"), t("2026-03-10T15:00:00+01:00"), TZ)).toBe(120);
    // samedi 18h → lundi 10h : 60 min samedi + 0 dimanche + 60 min lundi
    expect(openMinutesBetween(HOURS, t("2026-03-14T18:00:00+01:00"), t("2026-03-16T10:00:00+01:00"), TZ)).toBe(120);
    expect(openMinutesBetween(HOURS, t("2026-03-10T15:00:00+01:00"), t("2026-03-10T11:00:00+01:00"), TZ)).toBe(0);
  });

  it("calcule une échéance en minutes ouvrées", () => {
    expect(addOpenMinutes(HOURS, t("2026-03-10T11:30:00+01:00"), 60, TZ)).toBe(t("2026-03-10T14:30:00+01:00"));
    expect(addOpenMinutes(HOURS, t("2026-03-14T18:30:00+01:00"), 60, TZ)).toBe(t("2026-03-16T09:30:00+01:00"));
    expect(addOpenMinutes(HOURS, t("2026-03-10T11:30:00+01:00"), 0, TZ)).toBe(t("2026-03-10T11:30:00+01:00"));
    expect(addOpenMinutes(CLOSED, t("2026-03-10T11:30:00+01:00"), 10, TZ)).toBeNull();
  });

  it("trouve la prochaine ouverture", () => {
    expect(nextOpeningAt(HOURS, t("2026-03-10T10:00:00+01:00"), TZ)).toBe(t("2026-03-10T10:00:00+01:00"));
    expect(nextOpeningAt(HOURS, t("2026-03-10T12:15:00+01:00"), TZ)).toBe(t("2026-03-10T14:00:00+01:00"));
    expect(nextDayOpeningAt(HOURS, t("2026-03-10T10:00:00+01:00"), TZ)).toBe(t("2026-03-11T09:00:00+01:00"));
    expect(nextOpeningAt(CLOSED, t("2026-03-10T10:00:00+01:00"), TZ)).toBeNull();
  });
});

describe("horloge simulée", () => {
  it("avance, se met en pause, accélère", () => {
    const c = createClock(0, 2);
    expect(tickClock(c, 1000).nowMs).toBe(120_000);
    expect(tickClock(c, -5)).toBe(c);
    const p = pauseClock(c);
    expect(pauseClock(p)).toBe(p);
    expect(tickClock(p, 1000).nowMs).toBe(0);
    expect(resumeClock(c)).toBe(c);
    expect(tickClock(setClockSpeed(resumeClock(p), 10), 1000).nowMs).toBe(600_000);
  });

  it("refuse une vitesse nulle et un retour dans le passé", () => {
    expect(() => createClock(0, 0)).toThrow();
    expect(() => setClockSpeed(createClock(0), -1)).toThrow();
    expect(() => advanceClock(createClock(0), -1)).toThrow();
    expect(advanceClock(pauseClock(createClock(0)), 30).nowMs).toBe(30 * 60_000);
  });
});

describe("saut de nuit", () => {
  const hours = { a: HOURS };

  it("vendredi soir → samedi, samedi soir → lundi", () => {
    const fri = nightJump(createClock(t("2026-03-13T19:05:00+01:00")), hours, [], TZ);
    expect(fri.toMs).toBe(t("2026-03-14T09:00:00+01:00"));
    const sat = nightJump(fri.clock, hours, [], TZ);
    expect(sat.toMs).toBe(t("2026-03-16T09:00:00+01:00"));
  });

  it("pénalise les fiches ouvertes sans tâche future", () => {
    const school = lead(3918279); // rappel dépassé
    const safe = lead(3950155); // RDV le 10/03 15h
    const closed = { ...lead(3950140), status: "CLOS_SUCCES" as const };
    const evaporated = { ...lead(3950140), id: 1, isAccessibleInLms: false };
    const r = nightJump(createClock(t("2026-03-09T19:30:00+01:00")), hours, [school, safe, closed, evaporated], TZ);
    expect(r.penalizedLeadIds).toEqual([3918279]);
    expect(hasFutureTask(school, r.toMs)).toBe(false);
    expect(hasFutureTask({ ...school, callbacks: [{ dueAt: "2026-03-12T10:00:00+01:00", status: "PLANIFIE" }] }, r.toMs)).toBe(true);
  });

  it("échoue si rien n'ouvre jamais", () => {
    expect(() => nightJump(createClock(0), { a: CLOSED }, [], TZ)).toThrow(/jamais/);
  });
});

describe("planning", () => {
  const ctx: PlanningContext = {
    hoursByConcession: { "peugeot-orange": HOURS },
    restDaysByMember: { robin: ["MON"] },
    tz: TZ,
    nowMs: t("2026-03-10T11:00:00+01:00"),
  };
  const rdv = (id: string, iso: string, extra: Partial<PlannedItem> = {}): PlannedItem => ({
    id,
    kind: "APPOINTMENT",
    leadId: 1,
    memberId: "marc",
    concessionId: "peugeot-orange",
    startMs: t(iso),
    durationMinutes: 60,
    appointmentType: "SUR_PLACE",
    ...extra,
  });

  it("détecte deux RDV Sur place qui se chevauchent pour le même vendeur", () => {
    const issues = detectPlanningIssues([rdv("a", "2026-03-11T15:00:00+01:00"), rdv("b", "2026-03-11T15:30:00+01:00")], ctx);
    expect(issues).toEqual([{ code: "COLLISION", itemIds: ["a", "b"] }]);
  });

  it("ignore les chevauchements visio, entre vendeurs ou bout à bout", () => {
    const items = [
      rdv("a", "2026-03-11T15:00:00+01:00"),
      rdv("b", "2026-03-11T15:00:00+01:00", { appointmentType: "EN_VISIO" }),
      rdv("c", "2026-03-11T15:00:00+01:00", { memberId: "julien" }),
      rdv("d", "2026-03-11T16:00:00+01:00"),
    ];
    expect(detectPlanningIssues(items, ctx)).toEqual([]);
  });

  it("signale jour fermé, hors horaires, repos vendeur, passé et concession inconnue", () => {
    const issues = detectPlanningIssues(
      [
        rdv("dim", "2026-03-15T10:00:00+01:00"),
        rdv("midi", "2026-03-11T12:30:00+01:00"),
        rdv("repos", "2026-03-16T10:00:00+01:00", { memberId: "robin", kind: "CALLBACK", durationMinutes: 0 }),
        rdv("passe", "2026-03-10T10:00:00+01:00"),
        rdv("x", "2026-03-11T10:00:00+01:00", { concessionId: "inconnue" }),
      ],
      ctx,
    );
    expect(issues).toEqual([
      { code: "CLOSED_DAY", itemId: "dim" },
      { code: "OUTSIDE_OPENING_HOURS", itemId: "midi" },
      { code: "SELLER_REST_DAY", itemId: "repos" },
      { code: "IN_THE_PAST", itemId: "passe" },
      { code: "UNKNOWN_CONCESSION", itemId: "x" },
    ]);
  });

  it("valide une nouvelle tâche contre le planning du même vendeur", () => {
    const existing = [rdv("a", "2026-03-11T15:00:00+01:00"), rdv("b", "2026-03-15T10:00:00+01:00", { memberId: "julien" })];
    expect(validateNewTask(rdv("new", "2026-03-11T15:30:00+01:00"), existing, ctx)).toEqual([{ code: "COLLISION", itemIds: ["new", "a"] }]);
    expect(validateNewTask(rdv("ok", "2026-03-12T10:00:00+01:00"), existing, ctx)).toEqual([]);
  });
});

import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { TelemetryBatchSchema, TelemetryEventSchema } from "../upyourleads-config";

const ids = { tenantSlug: "plaque-paca", cohortId: randomUUID(), playerId: randomUUID(), sessionId: randomUUID() };
const event = (seq: number) => ({
  eventId: randomUUID(),
  ...ids,
  seq,
  occurredAt: "2026-12-11T10:00:00+01:00",
  simulatedAt: "2026-03-10T11:05:00+01:00",
  type: "CALLBACK_SCHEDULED" as const,
  leadId: 3918279,
  dueAt: "2026-03-10T14:00:00+01:00",
});

describe("TelemetryEventSchema", () => {
  it("valide un événement typé", () => {
    expect(TelemetryEventSchema.safeParse(event(0)).success).toBe(true);
  });

  it("refuse un type inconnu", () => {
    expect(TelemetryEventSchema.safeParse({ ...event(0), type: "CALL_UNDER_20S" }).success).toBe(false);
  });

  it("refuse un eventId qui n'est pas un UUID", () => {
    expect(TelemetryEventSchema.safeParse({ ...event(0), eventId: "abc" }).success).toBe(false);
  });
});

describe("TelemetryBatchSchema", () => {
  it("refuse un lot contenant deux fois le même eventId", () => {
    const e = event(0);
    const r = TelemetryBatchSchema.safeParse({ batchId: randomUUID(), sentAt: "2026-12-11T10:00:10+01:00", events: [e, { ...e, seq: 1 }] });
    expect(r.success).toBe(false);
  });
});

import { describe, expect, it } from "vitest";
import { acknowledge, createTelemetryQueue, dedupeEvents, groupByPlayer, recordEvent, takeBatch } from "../telemetry";

export const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const session = { tenantSlug: "plaque-paca", cohortId: uuid(1), playerId: uuid(2), sessionId: uuid(3) };

describe("file de télémétrie", () => {
  it("numérote, valide et met en file les événements", () => {
    let q = createTelemetryQueue(session);
    q = recordEvent(q, { type: "LEAD_OPENED", leadId: 3918279 }, { eventId: uuid(10), occurredAtMs: 0, simulatedAtMs: 1000 }).queue;
    const r = recordEvent(q, { type: "RECEPTIVITY_SET", leadId: 3918279, receptivity: "HOT" }, { eventId: uuid(11), occurredAtMs: 5, simulatedAtMs: 2000 });
    expect(r.event).toMatchObject({ seq: 1, playerId: uuid(2), occurredAt: "1970-01-01T00:00:00.005Z" });
    expect(r.queue.pending).toHaveLength(2);
    expect(() => recordEvent(q, { type: "LEAD_OPENED", leadId: -1 }, { eventId: uuid(12), occurredAtMs: 0, simulatedAtMs: 0 })).toThrow();
  });

  it("prépare des lots bornés et vide la file à l'accusé de réception", () => {
    let q = createTelemetryQueue(session);
    expect(takeBatch(q, { batchId: uuid(99), sentAtMs: 0 })).toBeNull();
    for (let i = 0; i < 3; i++) q = recordEvent(q, { type: "SESSION_RESUMED" }, { eventId: uuid(20 + i), occurredAtMs: i, simulatedAtMs: i }).queue;
    const batch = takeBatch(q, { batchId: uuid(99), sentAtMs: 10, maxEvents: 2 })!;
    expect(batch.events.map((e) => e.seq)).toEqual([0, 1]);
    expect(takeBatch(q, { batchId: uuid(98), sentAtMs: 10 })!.events).toHaveLength(3);
    q = acknowledge(q, batch.events.map((e) => e.eventId));
    expect(q.pending.map((e) => e.seq)).toEqual([2]);
  });

  it("dédoublonne et regroupe par joueur", () => {
    let q = createTelemetryQueue(session);
    q = recordEvent(q, { type: "SESSION_RESUMED" }, { eventId: uuid(30), occurredAtMs: 5, simulatedAtMs: 0 }).queue;
    q = recordEvent(q, { type: "SESSION_RESUMED" }, { eventId: uuid(31), occurredAtMs: 1, simulatedAtMs: 0 }).queue;
    const other = { ...q.pending[0]!, eventId: uuid(32), playerId: uuid(4) };
    const merged = dedupeEvents([...q.pending, q.pending[0]!, other]);
    expect(merged.map((e) => e.eventId)).toEqual([uuid(31), uuid(30), uuid(32)]);
    const groups = groupByPlayer([...q.pending, other]);
    expect([...groups.keys()]).toEqual([uuid(2), uuid(4)]);
    expect(groups.get(uuid(2))).toHaveLength(2);
  });
});

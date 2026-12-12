import { describe, it, expect } from "vitest";
import { createTelemetryQueue, recordEvent, takeBatch, acknowledge, dedupeEvents } from "../telemetry";
import type { TelemetrySessionRef } from "../telemetry";
import { TelemetryBatchSchema } from "../../schemas/upyourleads-config";

/* UUIDs valides version 4 pour les tests */
const UUID_A = "6ba7b810-9dad-41d1-80b4-00c04fd430c8";
const UUID_B = "6ba7b811-9dad-41d1-80b4-00c04fd430c8";
const UUID_C = "6ba7b812-9dad-41d1-80b4-00c04fd430c8";
const UUID_D = "6ba7b813-9dad-41d1-80b4-00c04fd430c8";
const UUID_E = "6ba7b814-9dad-41d1-80b4-00c04fd430c8";
const UUID_BATCH = "6ba7b815-9dad-41d1-80b4-00c04fd430c8";

const SESSION: TelemetrySessionRef = {
  tenantSlug: "test-tenant",
  cohortId: UUID_A,
  playerId: UUID_B,
  sessionId: UUID_C,
};

const BASE_META = {
  eventId: UUID_D,
  occurredAtMs: 1_700_000_000_000,
  simulatedAtMs: 1_700_000_000_000,
};

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function makeQueue() {
  return createTelemetryQueue(SESSION);
}

const EVENT_IDS = [UUID_D, UUID_E];
let eventIdx = 0;
function addEvent(q: ReturnType<typeof makeQueue>) {
  const eventId = EVENT_IDS[eventIdx % EVENT_IDS.length]!;
  eventIdx++;
  return recordEvent(
    q,
    { type: "SESSION_STARTED", presetId: "test-preset", role: "VENDEUR" },
    { ...BASE_META, eventId },
  );
}

/* -------------------------------------------------------------------------- */
/* Tests                                                                      */
/* -------------------------------------------------------------------------- */

describe("TelemetryQueue", () => {
  it("crée une queue vide", () => {
    eventIdx = 0;
    const q = makeQueue();
    expect(q.pending).toHaveLength(0);
    expect(q.nextSeq).toBe(0);
  });

  it("enregistre un événement et incrémente seq", () => {
    eventIdx = 0;
    const { queue } = addEvent(makeQueue());
    expect(queue.pending).toHaveLength(1);
    expect(queue.nextSeq).toBe(1);
  });

  it("retourne null si la queue est vide", () => {
    const batch = takeBatch(makeQueue(), { batchId: UUID_BATCH, sentAtMs: Date.now() });
    expect(batch).toBeNull();
  });

  it("produit un batch valide selon TelemetryBatchSchema", () => {
    eventIdx = 0;
    let q = makeQueue();
    ({ queue: q } = addEvent(q));
    ({ queue: q } = addEvent(q));
    const batch = takeBatch(q, { batchId: UUID_BATCH, sentAtMs: Date.now() });
    expect(batch).not.toBeNull();
    const result = TelemetryBatchSchema.safeParse(batch);
    expect(result.success).toBe(true);
  });

  it("acquitte les événements après envoi (idempotence)", () => {
    eventIdx = 0;
    let q = makeQueue();
    ({ queue: q } = addEvent(q));
    ({ queue: q } = addEvent(q));
    const batch = takeBatch(q, { batchId: UUID_BATCH, sentAtMs: Date.now() });
    expect(batch).not.toBeNull();
    const acked = acknowledge(q, batch!.events.map((e) => e.eventId));
    expect(acked.pending).toHaveLength(0);
  });

  it("ne retire que les événements acquittés", () => {
    eventIdx = 0;
    let q = makeQueue();
    ({ queue: q } = addEvent(q));
    ({ queue: q } = addEvent(q));
    const firstId = q.pending[0]!.eventId;
    const acked = acknowledge(q, [firstId]);
    expect(acked.pending).toHaveLength(1);
    expect(acked.pending[0]!.eventId).not.toBe(firstId);
  });
});

describe("dedupeEvents", () => {
  it("supprime les doublons d'eventId (idempotence réception)", () => {
    eventIdx = 0;
    let q = makeQueue();
    ({ queue: q } = addEvent(q));
    const event = q.pending[0]!;
    const deduped = dedupeEvents([event, event, event]);
    expect(deduped).toHaveLength(1);
  });

  it("conserve des événements distincts", () => {
    eventIdx = 0;
    let q = makeQueue();
    ({ queue: q } = addEvent(q));
    ({ queue: q } = addEvent(q));
    const deduped = dedupeEvents(q.pending);
    expect(deduped).toHaveLength(2);
  });
});

describe("TelemetryBatchSchema — validation RGPD", () => {
  it("refuse un lot avec des eventId dupliqués", () => {
    eventIdx = 0;
    let q = makeQueue();
    ({ queue: q } = addEvent(q));
    const event = q.pending[0]!;
    const batch = {
      batchId: UUID_BATCH,
      sentAt: new Date().toISOString(),
      events: [event, event],
    };
    const result = TelemetryBatchSchema.safeParse(batch);
    expect(result.success).toBe(false);
  });

  it("accepte un lot sans doublon", () => {
    eventIdx = 0;
    let q = makeQueue();
    ({ queue: q } = addEvent(q));
    ({ queue: q } = addEvent(q));
    const batch = {
      batchId: UUID_BATCH,
      sentAt: new Date().toISOString(),
      events: q.pending,
    };
    const result = TelemetryBatchSchema.safeParse(batch);
    expect(result.success).toBe(true);
  });
});

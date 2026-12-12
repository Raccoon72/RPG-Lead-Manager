/**
 * Télémétrie offline-first : buffer localStorage → batch 10s → POST /api/telemetry/batch
 * + flush sendBeacon sur fermeture d'onglet.
 */
function uuidv4(): string {
  return crypto.randomUUID();
}
import {
  createTelemetryQueue,
  recordEvent,
  takeBatch,
  acknowledge,
  type TelemetrySessionRef,
  type TelemetryPayload,
  type TelemetryQueue,
} from "../engine/telemetry";
import type { TelemetryBatch } from "../schemas/upyourleads-config";

const QUEUE_KEY = "uyl-telemetry-queue";
const BATCH_INTERVAL_MS = 10_000;
const API_ENDPOINT = "/api/telemetry/batch";

/* -------------------------------------------------------------------------- */
/* Persistence localStorage                                                   */
/* -------------------------------------------------------------------------- */

function loadQueue(sessionRef: TelemetrySessionRef): TelemetryQueue {
  if (typeof window === "undefined") return createTelemetryQueue(sessionRef);
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return createTelemetryQueue(sessionRef);
    const q = JSON.parse(raw) as TelemetryQueue;
    if (q.session.sessionId !== sessionRef.sessionId) return createTelemetryQueue(sessionRef);
    return q;
  } catch {
    return createTelemetryQueue(sessionRef);
  }
}

function saveQueue(q: TelemetryQueue): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
}

/* -------------------------------------------------------------------------- */
/* Envoi réseau                                                               */
/* -------------------------------------------------------------------------- */

async function sendBatch(batch: TelemetryBatch): Promise<boolean> {
  try {
    const res = await fetch(API_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(batch),
      keepalive: true,
    });
    return res.ok;
  } catch {
    return false;
  }
}

function sendBeaconBatch(batch: TelemetryBatch): void {
  if (typeof navigator === "undefined" || !navigator.sendBeacon) return;
  const blob = new Blob([JSON.stringify(batch)], { type: "application/json" });
  navigator.sendBeacon(API_ENDPOINT, blob);
}

/* -------------------------------------------------------------------------- */
/* Client                                                                     */
/* -------------------------------------------------------------------------- */

export class TelemetryClient {
  private queue: TelemetryQueue;
  private intervalId: ReturnType<typeof setInterval> | null = null;

  constructor(sessionRef: TelemetrySessionRef) {
    this.queue = loadQueue(sessionRef);
    this.startBatchLoop();
    if (typeof window !== "undefined") {
      window.addEventListener("visibilitychange", this.handleVisibilityChange);
    }
  }

  private handleVisibilityChange = () => {
    if (document.visibilityState === "hidden") this.flushBeacon();
  };

  record(payload: TelemetryPayload, simulatedAtMs: number): void {
    const { queue, event: _e } = recordEvent(this.queue, payload, {
      eventId: uuidv4(),
      occurredAtMs: Date.now(),
      simulatedAtMs,
    });
    this.queue = queue;
    saveQueue(this.queue);
  }

  private startBatchLoop(): void {
    if (typeof window === "undefined") return;
    this.intervalId = setInterval(() => { void this.flush(); }, BATCH_INTERVAL_MS);
  }

  async flush(): Promise<void> {
    const batch = takeBatch(this.queue, { batchId: uuidv4(), sentAtMs: Date.now() });
    if (!batch) return;
    const ok = await sendBatch(batch);
    if (ok) {
      this.queue = acknowledge(this.queue, batch.events.map((e) => e.eventId));
      saveQueue(this.queue);
    }
  }

  flushBeacon(): void {
    const batch = takeBatch(this.queue, { batchId: uuidv4(), sentAtMs: Date.now() });
    if (!batch) return;
    sendBeaconBatch(batch);
    this.queue = acknowledge(this.queue, batch.events.map((e) => e.eventId));
    saveQueue(this.queue);
  }

  destroy(): void {
    if (this.intervalId !== null) clearInterval(this.intervalId);
    if (typeof window !== "undefined") {
      window.removeEventListener("visibilitychange", this.handleVisibilityChange);
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Singleton de session                                                       */
/* -------------------------------------------------------------------------- */

let _client: TelemetryClient | null = null;

export function initTelemetry(session: { tenantSlug: string; memberId: string }): TelemetryClient {
  _client?.destroy();
  const ref: TelemetrySessionRef = {
    tenantSlug: session.tenantSlug,
    cohortId: uuidv4(),
    playerId: session.memberId,
    sessionId: uuidv4(),
  };
  _client = new TelemetryClient(ref);
  return _client;
}

export function getTelemetry(): TelemetryClient | null {
  return _client;
}

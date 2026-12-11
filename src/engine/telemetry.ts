/**
 * File de télémétrie pure (le stockage localStorage et l'envoi réseau vivent
 * dans src/lib/telemetry-client.ts). Les identifiants sont injectés pour
 * garder les fonctions déterministes.
 */
import {
  TelemetryBatchSchema,
  TelemetryEventSchema,
  type TelemetryBatch,
  type TelemetryEvent,
} from "../schemas/upyourleads-config";
import { iso } from "./lead-ops";

export interface TelemetrySessionRef {
  tenantSlug: string;
  cohortId: string;
  playerId: string;
  sessionId: string;
}

type BaseKeys = "eventId" | "tenantSlug" | "cohortId" | "playerId" | "sessionId" | "seq" | "occurredAt" | "simulatedAt";
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
export type TelemetryPayload = DistributiveOmit<TelemetryEvent, BaseKeys>;

export interface TelemetryQueue {
  session: TelemetrySessionRef;
  nextSeq: number;
  pending: TelemetryEvent[];
}

export function createTelemetryQueue(session: TelemetrySessionRef): TelemetryQueue {
  return { session, nextSeq: 0, pending: [] };
}

export function recordEvent(
  queue: TelemetryQueue,
  payload: TelemetryPayload,
  meta: { eventId: string; occurredAtMs: number; simulatedAtMs: number },
): { queue: TelemetryQueue; event: TelemetryEvent } {
  const event = TelemetryEventSchema.parse({
    ...payload,
    ...queue.session,
    eventId: meta.eventId,
    seq: queue.nextSeq,
    occurredAt: iso(meta.occurredAtMs),
    simulatedAt: iso(meta.simulatedAtMs),
  });
  return { queue: { ...queue, nextSeq: queue.nextSeq + 1, pending: [...queue.pending, event] }, event };
}

/** Prépare un lot (les événements restent en file jusqu'à l'accusé de réception). */
export function takeBatch(queue: TelemetryQueue, meta: { batchId: string; sentAtMs: number; maxEvents?: number }): TelemetryBatch | null {
  if (queue.pending.length === 0) return null;
  return TelemetryBatchSchema.parse({ batchId: meta.batchId, sentAt: iso(meta.sentAtMs), events: queue.pending.slice(0, meta.maxEvents ?? 100) });
}

export function acknowledge(queue: TelemetryQueue, eventIds: readonly string[]): TelemetryQueue {
  const done = new Set(eventIds);
  return { ...queue, pending: queue.pending.filter((e) => !done.has(e.eventId)) };
}

/** Fusionne des événements reçus plusieurs fois (rejeu sendBeacon) et les trie. */
export function dedupeEvents(events: readonly TelemetryEvent[]): TelemetryEvent[] {
  const seen = new Map<string, TelemetryEvent>();
  for (const e of events) if (!seen.has(e.eventId)) seen.set(e.eventId, e);
  return [...seen.values()].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.seq - b.seq);
}

export function groupByPlayer(events: readonly TelemetryEvent[]): Map<string, TelemetryEvent[]> {
  const out = new Map<string, TelemetryEvent[]>();
  for (const e of dedupeEvents(events)) out.set(e.playerId, [...(out.get(e.playerId) ?? []), e]);
  return out;
}

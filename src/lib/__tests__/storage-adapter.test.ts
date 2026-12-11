import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as dbSchema from "../../db/schema";
import { PLAQUE_PACA_DETOX } from "../../presets/plaque-paca-detox";
import type { TelemetryBatch } from "../../schemas/upyourleads-config";
import {
  KeyValueStorageAdapter,
  MemoryStorage,
  PostgresStorageAdapter,
  createStorageAdapter,
  type AppDatabase,
  type StorageAdapter,
} from "../storage-adapter";

const config = PLAQUE_PACA_DETOX.config;

function batchFor(cohortId: string, playerId: string, n = 3): TelemetryBatch {
  const sessionId = randomUUID();
  return {
    batchId: randomUUID(),
    sentAt: "2026-12-11T10:00:10+01:00",
    events: Array.from({ length: n }, (_, seq) => ({
      eventId: randomUUID(),
      tenantSlug: config.slug,
      cohortId,
      playerId,
      sessionId,
      seq,
      occurredAt: `2026-12-11T10:00:0${seq}+01:00`,
      simulatedAt: "2026-03-10T11:00:00+01:00",
      type: "LEAD_OPENED" as const,
      leadId: 3918279,
    })),
  };
}

/** Scénario commun à tous les backends. */
async function exerciseAdapter(adapter: StorageAdapter) {
  await adapter.saveTenantConfig(config);
  expect(await adapter.getTenantConfig(config.slug)).toEqual(config);
  expect(await adapter.listTenantConfigs()).toEqual([{ slug: config.slug, name: config.name, lifecycle: config.lifecycle }]);
  expect(await adapter.getTenantConfig("absent")).toBeNull();

  const cohortId = randomUUID();
  await adapter.saveCohort({ id: cohortId, tenantSlug: config.slug, slug: "paca-mars", label: "PACA mars", presetId: "plaque-paca-detox", lifecycle: "LIVE", startsAt: null, endsAt: null });
  expect((await adapter.getCohortBySlug("paca-mars"))?.id).toBe(cohortId);

  const playerId = randomUUID();
  await adapter.savePlayer({ id: playerId, cohortId, concessionId: "citroen-grasse", displayName: "Joueur 1", role: "VENDEUR", pinHash: "hash" });
  expect((await adapter.findPlayer(cohortId, "citroen-grasse", "Joueur 1"))?.id).toBe(playerId);

  const batch = batchFor(cohortId, playerId);
  expect(await adapter.ingestTelemetryBatch(batch)).toEqual({ batchId: batch.batchId, duplicateBatch: false, accepted: 3, duplicateEvents: 0 });
  // Rejeu du même lot (sendBeacon + batching) : idempotent.
  expect(await adapter.ingestTelemetryBatch(batch)).toMatchObject({ duplicateBatch: true, accepted: 0 });
  // Nouveau lot qui reprend un événement déjà reçu.
  const retry = { ...batchFor(cohortId, playerId, 1), events: [batch.events[0]!] };
  expect(await adapter.ingestTelemetryBatch(retry)).toMatchObject({ duplicateBatch: false, accepted: 0, duplicateEvents: 1 });

  const events = await adapter.listTelemetry(cohortId);
  expect(events.map((e) => e.eventId)).toEqual(batch.events.map((e) => e.eventId));
}

describe("KeyValueStorageAdapter", () => {
  it("fonctionne en mémoire", async () => {
    await exerciseAdapter(new KeyValueStorageAdapter(new MemoryStorage(), "memory"));
  });

  it("persiste dans un Storage de type localStorage", async () => {
    const storage = new MemoryStorage();
    await exerciseAdapter(new KeyValueStorageAdapter(storage, "local-storage"));
    const reopened = new KeyValueStorageAdapter(storage, "local-storage");
    expect(await reopened.getTenantConfig(config.slug)).toEqual(config);
  });

  it("refuse une config invalide", async () => {
    const adapter = new KeyValueStorageAdapter(new MemoryStorage(), "memory");
    await expect(adapter.saveTenantConfig({ ...config, concessions: [] })).rejects.toThrow();
  });
});

describe("createStorageAdapter (bascule automatique)", () => {
  it("bascule en mémoire sans DATABASE_URL ni localStorage", async () => {
    const adapter = await createStorageAdapter({ databaseUrl: null, storage: null });
    expect(adapter.kind).toBe("memory");
    expect(adapter.fallbackReason).toBe("DATABASE_URL absent");
  });

  it("bascule sur localStorage quand il existe", async () => {
    const adapter = await createStorageAdapter({ databaseUrl: null, storage: new MemoryStorage() });
    expect(adapter.kind).toBe("local-storage");
  });

  it("bascule quand PostgreSQL est injoignable", async () => {
    const adapter = await createStorageAdapter({ databaseUrl: "postgres://u:p@127.0.0.1:1/db", storage: null, connectTimeoutSeconds: 1 });
    expect(adapter.kind).toBe("memory");
    expect(adapter.fallbackReason).toMatch(/PostgreSQL indisponible/);
  });
});

describe("PostgresStorageAdapter (PGlite, migration Drizzle réelle)", () => {
  let client: PGlite;
  let adapter: PostgresStorageAdapter;

  beforeAll(async () => {
    client = new PGlite();
    const dir = join(__dirname, "../../../drizzle");
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
      for (const stmt of readFileSync(join(dir, file), "utf8").split("--> statement-breakpoint")) {
        if (stmt.trim()) await client.exec(stmt);
      }
    }
    adapter = new PostgresStorageAdapter(drizzle(client, { schema: dbSchema }) as unknown as AppDatabase);
  });

  afterAll(async () => {
    await client.close();
  });

  it("passe le même scénario que les backends de secours", async () => {
    await exerciseAdapter(adapter);
  });
});

import { and, asc, eq, inArray } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as dbSchema from "../db/schema";
import {
  TelemetryBatchSchema,
  UpyourleadsTenantConfigSchema,
  type TelemetryBatch,
  type TelemetryEvent,
  type UpyourleadsTenantConfig,
} from "../schemas/upyourleads-config";

/* -------------------------------------------------------------------------- */
/* Contrat                                                                    */
/* -------------------------------------------------------------------------- */

export type Lifecycle = "DRAFT" | "LIVE" | "FROZEN" | "ARCHIVED";
export type PlayerRole = "VENDEUR" | "ESELLER" | "CHEF_DES_VENTES" | "DIRECTEUR";

export interface TenantSummary {
  slug: string;
  name: string;
  lifecycle: Lifecycle;
}

export interface CohortRecord {
  id: string;
  tenantSlug: string;
  slug: string;
  label: string;
  presetId: string;
  lifecycle: Lifecycle;
  startsAt: string | null;
  endsAt: string | null;
}

export interface PlayerRecord {
  id: string;
  cohortId: string;
  concessionId: string;
  displayName: string;
  role: PlayerRole;
  pinHash: string;
}

export interface IngestResult {
  batchId: string;
  /** Lot déjà reçu : rien n'a été réécrit. */
  duplicateBatch: boolean;
  accepted: number;
  /** Événements ignorés car leur eventId existait déjà. */
  duplicateEvents: number;
}

export type StorageKind = "postgres" | "local-storage" | "memory";

export interface StorageAdapter {
  readonly kind: StorageKind;
  /** Raison de la bascule si PostgreSQL était demandé mais indisponible. */
  readonly fallbackReason: string | null;
  saveTenantConfig(config: UpyourleadsTenantConfig): Promise<void>;
  getTenantConfig(slug: string): Promise<UpyourleadsTenantConfig | null>;
  listTenantConfigs(): Promise<TenantSummary[]>;
  saveCohort(cohort: CohortRecord): Promise<void>;
  getCohortBySlug(slug: string): Promise<CohortRecord | null>;
  savePlayer(player: PlayerRecord): Promise<void>;
  findPlayer(cohortId: string, concessionId: string, displayName: string): Promise<PlayerRecord | null>;
  ingestTelemetryBatch(batch: TelemetryBatch): Promise<IngestResult>;
  listTelemetry(cohortId: string): Promise<TelemetryEvent[]>;
  close(): Promise<void>;
}

/** Un lot vient d'un seul poste : une cohorte, un joueur. */
function batchOwner(batch: TelemetryBatch): { cohortId: string; playerId: string } {
  const first = batch.events[0]!;
  for (const e of batch.events) {
    if (e.cohortId !== first.cohortId || e.playerId !== first.playerId) {
      throw new Error("Un lot de télémétrie doit provenir d'une seule cohorte et d'un seul joueur");
    }
  }
  return { cohortId: first.cohortId, playerId: first.playerId };
}

/* -------------------------------------------------------------------------- */
/* Backend clé/valeur : localStorage ou mémoire                               */
/* -------------------------------------------------------------------------- */

/** Sous-ensemble de l'API Web Storage utilisé ici. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export class MemoryStorage implements StorageLike {
  private readonly map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
}

interface KvBatch {
  batchId: string;
  cohortId: string;
  playerId: string;
  eventCount: number;
  acceptedCount: number;
  sentAt: string;
}

export class KeyValueStorageAdapter implements StorageAdapter {
  constructor(
    private readonly storage: StorageLike,
    readonly kind: "local-storage" | "memory",
    readonly fallbackReason: string | null = null,
    private readonly prefix = "uyl:v1:",
  ) {}

  private read<T>(name: string): T[] {
    const raw = this.storage.getItem(this.prefix + name);
    if (!raw) return [];
    try {
      const parsed: unknown = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as T[]) : [];
    } catch {
      return [];
    }
  }

  private write<T>(name: string, rows: T[]): void {
    this.storage.setItem(this.prefix + name, JSON.stringify(rows));
  }

  private upsert<T>(name: string, row: T, same: (a: T) => boolean): void {
    const rows = this.read<T>(name).filter((r) => !same(r));
    rows.push(row);
    this.write(name, rows);
  }

  async saveTenantConfig(config: UpyourleadsTenantConfig): Promise<void> {
    const valid = UpyourleadsTenantConfigSchema.parse(config);
    this.upsert("tenants", valid, (r) => r.slug === valid.slug);
  }

  async getTenantConfig(slug: string): Promise<UpyourleadsTenantConfig | null> {
    const row = this.read<unknown>("tenants").find((r) => (r as { slug?: string }).slug === slug);
    return row ? UpyourleadsTenantConfigSchema.parse(row) : null;
  }

  async listTenantConfigs(): Promise<TenantSummary[]> {
    return this.read<UpyourleadsTenantConfig>("tenants").map(({ slug, name, lifecycle }) => ({ slug, name, lifecycle }));
  }

  async saveCohort(cohort: CohortRecord): Promise<void> {
    this.upsert("cohorts", cohort, (r) => r.id === cohort.id);
  }

  async getCohortBySlug(slug: string): Promise<CohortRecord | null> {
    return this.read<CohortRecord>("cohorts").find((c) => c.slug === slug) ?? null;
  }

  async savePlayer(player: PlayerRecord): Promise<void> {
    this.upsert("players", player, (r) => r.id === player.id);
  }

  async findPlayer(cohortId: string, concessionId: string, displayName: string): Promise<PlayerRecord | null> {
    return (
      this.read<PlayerRecord>("players").find(
        (p) => p.cohortId === cohortId && p.concessionId === concessionId && p.displayName === displayName,
      ) ?? null
    );
  }

  async ingestTelemetryBatch(input: TelemetryBatch): Promise<IngestResult> {
    const batch = TelemetryBatchSchema.parse(input);
    const owner = batchOwner(batch);
    const batches = this.read<KvBatch>("batches");
    if (batches.some((b) => b.batchId === batch.batchId)) {
      return { batchId: batch.batchId, duplicateBatch: true, accepted: 0, duplicateEvents: batch.events.length };
    }
    const events = this.read<TelemetryEvent>("telemetry");
    const known = new Set(events.map((e) => e.eventId));
    const fresh = batch.events.filter((e) => !known.has(e.eventId));
    this.write("telemetry", [...events, ...fresh]);
    batches.push({ batchId: batch.batchId, ...owner, eventCount: batch.events.length, acceptedCount: fresh.length, sentAt: batch.sentAt });
    this.write("batches", batches);
    return { batchId: batch.batchId, duplicateBatch: false, accepted: fresh.length, duplicateEvents: batch.events.length - fresh.length };
  }

  async listTelemetry(cohortId: string): Promise<TelemetryEvent[]> {
    return this.read<TelemetryEvent>("telemetry")
      .filter((e) => e.cohortId === cohortId)
      .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt) || a.seq - b.seq);
  }

  async close(): Promise<void> {}
}

/* -------------------------------------------------------------------------- */
/* PostgreSQL (Drizzle)                                                       */
/* -------------------------------------------------------------------------- */

export type AppDatabase = PgDatabase<PgQueryResultHKT, typeof dbSchema>;

export class PostgresStorageAdapter implements StorageAdapter {
  readonly kind = "postgres" as const;
  readonly fallbackReason = null;

  constructor(
    private readonly db: AppDatabase,
    private readonly onClose: () => Promise<void> = async () => {},
  ) {}

  async saveTenantConfig(config: UpyourleadsTenantConfig): Promise<void> {
    const valid = UpyourleadsTenantConfigSchema.parse(config);
    const values = {
      slug: valid.slug,
      name: valid.name,
      lifecycle: valid.lifecycle,
      schemaVersion: valid.schemaVersion,
      config: valid,
    };
    await this.db
      .insert(dbSchema.tenantConfigs)
      .values(values)
      .onConflictDoUpdate({ target: dbSchema.tenantConfigs.slug, set: { ...values, updatedAt: new Date() } });
  }

  async getTenantConfig(slug: string): Promise<UpyourleadsTenantConfig | null> {
    const [row] = await this.db
      .select({ config: dbSchema.tenantConfigs.config })
      .from(dbSchema.tenantConfigs)
      .where(eq(dbSchema.tenantConfigs.slug, slug))
      .limit(1);
    return row ? UpyourleadsTenantConfigSchema.parse(row.config) : null;
  }

  async listTenantConfigs(): Promise<TenantSummary[]> {
    return this.db
      .select({ slug: dbSchema.tenantConfigs.slug, name: dbSchema.tenantConfigs.name, lifecycle: dbSchema.tenantConfigs.lifecycle })
      .from(dbSchema.tenantConfigs)
      .orderBy(asc(dbSchema.tenantConfigs.slug));
  }

  async saveCohort(c: CohortRecord): Promise<void> {
    const [tenant] = await this.db
      .select({ id: dbSchema.tenantConfigs.id })
      .from(dbSchema.tenantConfigs)
      .where(eq(dbSchema.tenantConfigs.slug, c.tenantSlug))
      .limit(1);
    if (!tenant) throw new Error(`Tenant inconnu : ${c.tenantSlug}`);
    const values = {
      id: c.id,
      tenantConfigId: tenant.id,
      slug: c.slug,
      label: c.label,
      presetId: c.presetId,
      lifecycle: c.lifecycle,
      startsAt: c.startsAt ? new Date(c.startsAt) : null,
      endsAt: c.endsAt ? new Date(c.endsAt) : null,
    };
    await this.db.insert(dbSchema.deploymentCohorts).values(values).onConflictDoUpdate({ target: dbSchema.deploymentCohorts.id, set: values });
  }

  async getCohortBySlug(slug: string): Promise<CohortRecord | null> {
    const [row] = await this.db
      .select({ cohort: dbSchema.deploymentCohorts, tenantSlug: dbSchema.tenantConfigs.slug })
      .from(dbSchema.deploymentCohorts)
      .innerJoin(dbSchema.tenantConfigs, eq(dbSchema.deploymentCohorts.tenantConfigId, dbSchema.tenantConfigs.id))
      .where(eq(dbSchema.deploymentCohorts.slug, slug))
      .limit(1);
    if (!row) return null;
    const c = row.cohort;
    return {
      id: c.id,
      tenantSlug: row.tenantSlug,
      slug: c.slug,
      label: c.label,
      presetId: c.presetId,
      lifecycle: c.lifecycle,
      startsAt: c.startsAt?.toISOString() ?? null,
      endsAt: c.endsAt?.toISOString() ?? null,
    };
  }

  async savePlayer(p: PlayerRecord): Promise<void> {
    await this.db.insert(dbSchema.cohortPlayers).values(p).onConflictDoUpdate({ target: dbSchema.cohortPlayers.id, set: p });
  }

  async findPlayer(cohortId: string, concessionId: string, displayName: string): Promise<PlayerRecord | null> {
    const t = dbSchema.cohortPlayers;
    const [row] = await this.db
      .select({ id: t.id, cohortId: t.cohortId, concessionId: t.concessionId, displayName: t.displayName, role: t.role, pinHash: t.pinHash })
      .from(t)
      .where(and(eq(t.cohortId, cohortId), eq(t.concessionId, concessionId), eq(t.displayName, displayName)))
      .limit(1);
    return row ?? null;
  }

  async ingestTelemetryBatch(input: TelemetryBatch): Promise<IngestResult> {
    const batch = TelemetryBatchSchema.parse(input);
    const owner = batchOwner(batch);
    return this.db.transaction(async (tx) => {
      const inserted = await tx
        .insert(dbSchema.telemetrySyncBatches)
        .values({
          batchId: batch.batchId,
          ...owner,
          eventCount: batch.events.length,
          acceptedCount: 0,
          status: "ACCEPTED",
          sentAt: new Date(batch.sentAt),
        })
        .onConflictDoNothing()
        .returning({ batchId: dbSchema.telemetrySyncBatches.batchId });
      if (inserted.length === 0) {
        return { batchId: batch.batchId, duplicateBatch: true, accepted: 0, duplicateEvents: batch.events.length };
      }
      const rows = await tx
        .insert(dbSchema.telemetryLogs)
        .values(
          batch.events.map((e) => ({
            eventId: e.eventId,
            batchId: batch.batchId,
            cohortId: e.cohortId,
            playerId: e.playerId,
            sessionId: e.sessionId,
            type: e.type,
            seq: e.seq,
            occurredAt: new Date(e.occurredAt),
            simulatedAt: new Date(e.simulatedAt),
            payload: e,
          })),
        )
        .onConflictDoNothing()
        .returning({ eventId: dbSchema.telemetryLogs.eventId });
      const accepted = rows.length;
      await tx
        .update(dbSchema.telemetrySyncBatches)
        .set({ acceptedCount: accepted, status: accepted === batch.events.length ? "ACCEPTED" : "PARTIAL" })
        .where(eq(dbSchema.telemetrySyncBatches.batchId, batch.batchId));
      return { batchId: batch.batchId, duplicateBatch: false, accepted, duplicateEvents: batch.events.length - accepted };
    });
  }

  async listTelemetry(cohortId: string): Promise<TelemetryEvent[]> {
    const t = dbSchema.telemetryLogs;
    const rows = await this.db.select({ payload: t.payload }).from(t).where(eq(t.cohortId, cohortId)).orderBy(asc(t.occurredAt), asc(t.seq));
    return rows.map((r) => r.payload as TelemetryEvent);
  }

  /** Utilitaire pour les tests et la purge RGPD. */
  async deleteTelemetry(eventIds: string[]): Promise<void> {
    if (eventIds.length) await this.db.delete(dbSchema.telemetryLogs).where(inArray(dbSchema.telemetryLogs.eventId, eventIds));
  }

  async close(): Promise<void> {
    await this.onClose();
  }
}

/* -------------------------------------------------------------------------- */
/* Fabrique avec bascule automatique                                          */
/* -------------------------------------------------------------------------- */

export interface CreateStorageOptions {
  /** Par défaut `process.env.DATABASE_URL` côté serveur. */
  databaseUrl?: string | null;
  /** Par défaut `globalThis.localStorage` s'il existe. */
  storage?: StorageLike | null;
  connectTimeoutSeconds?: number;
}

function defaultDatabaseUrl(): string | null {
  const env = typeof process !== "undefined" ? process.env : undefined;
  return env?.DATABASE_URL?.trim() || null;
}

function defaultStorage(): StorageLike | null {
  try {
    const ls = (globalThis as { localStorage?: StorageLike }).localStorage;
    return ls ?? null;
  } catch {
    return null;
  }
}

/**
 * PostgreSQL si `databaseUrl` est fourni ET joignable ; sinon localStorage ;
 * sinon mémoire. Ne lève jamais d'erreur à cause d'une base absente.
 */
export async function createStorageAdapter(options: CreateStorageOptions = {}): Promise<StorageAdapter> {
  const url = options.databaseUrl === undefined ? defaultDatabaseUrl() : options.databaseUrl;
  let fallbackReason: string | null = null;

  if (url) {
    try {
      const { default: postgres } = await import("postgres");
      const { drizzle } = await import("drizzle-orm/postgres-js");
      const client = postgres(url, { connect_timeout: options.connectTimeoutSeconds ?? 3, max: 5, onnotice: () => {} });
      try {
        await client`select 1`;
      } catch (err) {
        await client.end({ timeout: 0 }).catch(() => {});
        throw err;
      }
      const db = drizzle(client, { schema: dbSchema });
      return new PostgresStorageAdapter(db as unknown as AppDatabase, () => client.end());
    } catch (err) {
      fallbackReason = `PostgreSQL indisponible : ${err instanceof Error ? err.message : String(err)}`;
    }
  } else {
    fallbackReason = "DATABASE_URL absent";
  }

  const storage = options.storage === undefined ? defaultStorage() : options.storage;
  if (storage) return new KeyValueStorageAdapter(storage, "local-storage", fallbackReason);
  return new KeyValueStorageAdapter(new MemoryStorage(), "memory", fallbackReason);
}

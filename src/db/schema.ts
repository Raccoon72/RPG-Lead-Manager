import {
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { UpyourleadsTenantConfig } from "../schemas/upyourleads-config";

export const lifecycleEnum = pgEnum("lifecycle", ["DRAFT", "LIVE", "FROZEN", "ARCHIVED"]);
export const playerRoleEnum = pgEnum("player_role", ["VENDEUR", "ESELLER", "CHEF_DES_VENTES", "DIRECTEUR"]);
export const batchStatusEnum = pgEnum("batch_status", ["ACCEPTED", "PARTIAL", "REJECTED"]);

/** Configuration tenant validée par UpyourleadsTenantConfigSchema, stockée en JSONB. */
export const tenantConfigs = pgTable("tenant_configs", {
  id: uuid("id").primaryKey().defaultRandom(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  lifecycle: lifecycleEnum("lifecycle").notNull().default("DRAFT"),
  schemaVersion: integer("schema_version").notNull(),
  config: jsonb("config").$type<UpyourleadsTenantConfig>().notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

/** Session de déploiement (une promo, un site, une date) accessible via /play/[slug]. */
export const deploymentCohorts = pgTable(
  "deployment_cohorts",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantConfigId: uuid("tenant_config_id")
      .notNull()
      .references(() => tenantConfigs.id, { onDelete: "cascade" }),
    slug: text("slug").notNull().unique(),
    label: text("label").notNull(),
    presetId: text("preset_id").notNull(),
    lifecycle: lifecycleEnum("lifecycle").notNull().default("DRAFT"),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("deployment_cohorts_tenant_idx").on(t.tenantConfigId)],
);

/** Joueur : Concession → Nom → PIN 4 chiffres (stocké haché). */
export const cohortPlayers = pgTable(
  "cohort_players",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => deploymentCohorts.id, { onDelete: "cascade" }),
    concessionId: text("concession_id").notNull(),
    displayName: text("display_name").notNull(),
    role: playerRoleEnum("role").notNull(),
    pinHash: text("pin_hash").notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("cohort_players_identity_uq").on(t.cohortId, t.concessionId, t.displayName)],
);

/** Lot reçu par POST /api/telemetry/batch (UUID idempotent). */
export const telemetrySyncBatches = pgTable(
  "telemetry_sync_batches",
  {
    batchId: uuid("batch_id").primaryKey(),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => deploymentCohorts.id, { onDelete: "cascade" }),
    playerId: uuid("player_id")
      .notNull()
      .references(() => cohortPlayers.id, { onDelete: "cascade" }),
    eventCount: integer("event_count").notNull(),
    acceptedCount: integer("accepted_count").notNull(),
    status: batchStatusEnum("status").notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("telemetry_sync_batches_cohort_idx").on(t.cohortId)],
);

/** Événement de télémétrie unitaire ; eventId (UUID client) garantit l'idempotence. */
export const telemetryLogs = pgTable(
  "telemetry_logs",
  {
    eventId: uuid("event_id").primaryKey(),
    batchId: uuid("batch_id")
      .notNull()
      .references(() => telemetrySyncBatches.batchId, { onDelete: "cascade" }),
    cohortId: uuid("cohort_id")
      .notNull()
      .references(() => deploymentCohorts.id, { onDelete: "cascade" }),
    playerId: uuid("player_id")
      .notNull()
      .references(() => cohortPlayers.id, { onDelete: "cascade" }),
    sessionId: uuid("session_id").notNull(),
    type: text("type").notNull(),
    seq: integer("seq").notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    simulatedAt: timestamp("simulated_at", { withTimezone: true }).notNull(),
    payload: jsonb("payload").notNull(),
    receivedAt: timestamp("received_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("telemetry_logs_cohort_type_idx").on(t.cohortId, t.type),
    index("telemetry_logs_player_idx").on(t.playerId, t.occurredAt),
  ],
);

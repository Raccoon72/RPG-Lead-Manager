CREATE TYPE "public"."batch_status" AS ENUM('ACCEPTED', 'PARTIAL', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."lifecycle" AS ENUM('DRAFT', 'LIVE', 'FROZEN', 'ARCHIVED');--> statement-breakpoint
CREATE TYPE "public"."player_role" AS ENUM('VENDEUR', 'ESELLER', 'CHEF_DES_VENTES', 'DIRECTEUR');--> statement-breakpoint
CREATE TABLE "cohort_players" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cohort_id" uuid NOT NULL,
	"concession_id" text NOT NULL,
	"display_name" text NOT NULL,
	"role" "player_role" NOT NULL,
	"pin_hash" text NOT NULL,
	"last_seen_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "deployment_cohorts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_config_id" uuid NOT NULL,
	"slug" text NOT NULL,
	"label" text NOT NULL,
	"preset_id" text NOT NULL,
	"lifecycle" "lifecycle" DEFAULT 'DRAFT' NOT NULL,
	"starts_at" timestamp with time zone,
	"ends_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "deployment_cohorts_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "telemetry_logs" (
	"event_id" uuid PRIMARY KEY NOT NULL,
	"batch_id" uuid NOT NULL,
	"cohort_id" uuid NOT NULL,
	"player_id" uuid NOT NULL,
	"session_id" uuid NOT NULL,
	"type" text NOT NULL,
	"seq" integer NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"simulated_at" timestamp with time zone NOT NULL,
	"payload" jsonb NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "telemetry_sync_batches" (
	"batch_id" uuid PRIMARY KEY NOT NULL,
	"cohort_id" uuid NOT NULL,
	"player_id" uuid NOT NULL,
	"event_count" integer NOT NULL,
	"accepted_count" integer NOT NULL,
	"status" "batch_status" NOT NULL,
	"sent_at" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tenant_configs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"lifecycle" "lifecycle" DEFAULT 'DRAFT' NOT NULL,
	"schema_version" integer NOT NULL,
	"config" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tenant_configs_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
ALTER TABLE "cohort_players" ADD CONSTRAINT "cohort_players_cohort_id_deployment_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."deployment_cohorts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deployment_cohorts" ADD CONSTRAINT "deployment_cohorts_tenant_config_id_tenant_configs_id_fk" FOREIGN KEY ("tenant_config_id") REFERENCES "public"."tenant_configs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telemetry_logs" ADD CONSTRAINT "telemetry_logs_batch_id_telemetry_sync_batches_batch_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."telemetry_sync_batches"("batch_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telemetry_logs" ADD CONSTRAINT "telemetry_logs_cohort_id_deployment_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."deployment_cohorts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telemetry_logs" ADD CONSTRAINT "telemetry_logs_player_id_cohort_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."cohort_players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telemetry_sync_batches" ADD CONSTRAINT "telemetry_sync_batches_cohort_id_deployment_cohorts_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."deployment_cohorts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "telemetry_sync_batches" ADD CONSTRAINT "telemetry_sync_batches_player_id_cohort_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."cohort_players"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "cohort_players_identity_uq" ON "cohort_players" USING btree ("cohort_id","concession_id","display_name");--> statement-breakpoint
CREATE INDEX "deployment_cohorts_tenant_idx" ON "deployment_cohorts" USING btree ("tenant_config_id");--> statement-breakpoint
CREATE INDEX "telemetry_logs_cohort_type_idx" ON "telemetry_logs" USING btree ("cohort_id","type");--> statement-breakpoint
CREATE INDEX "telemetry_logs_player_idx" ON "telemetry_logs" USING btree ("player_id","occurred_at");--> statement-breakpoint
CREATE INDEX "telemetry_sync_batches_cohort_idx" ON "telemetry_sync_batches" USING btree ("cohort_id");
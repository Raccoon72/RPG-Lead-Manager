import { z } from "zod";
import { IdSchema, IsoDateTimeSchema } from "./common";
import { LeadStateSchema } from "./lead-state";
import { UpyourleadsTenantConfigSchema } from "./upyourleads-config";

/** Fonctionnalités de jeu déblocables par palier (onboarding progressif). */
export const GameFeatureSchema = z.enum([
  "STREET",
  "LEAD_SHEET",
  "COMMENT",
  "CALLBACK",
  "APPOINTMENT",
  "ACTIVE_LISTENING_CALLS",
  "STOCK_BROWSER",
  "LEAD_ACTIONS",
  "TEMPTATIONS",
  "SVI",
  "ORDER_GIVER_JOURNEYS",
  "PLANNING_COLLISIONS",
]);
export type GameFeature = z.infer<typeof GameFeatureSchema>;

export const ProgressionStageSchema = z.object({
  id: IdSchema,
  label: z.string().min(1),
  features: z.array(GameFeatureSchema).min(1),
  /** Leads entrants par heure simulée. */
  leadsPerSimulatedHour: z.number().positive(),
  /** Minutes simulées par seconde réelle. */
  timeScale: z.number().positive(),
  objective: z.string().min(1),
});

export const ScenarioPresetSchema = z
  .object({
    id: IdSchema,
    label: z.string().min(1),
    mode: z.enum(["DETOX_SENIOR", "ONBOARDING_JUNIOR"]),
    description: z.string().min(1),
    simulationStartAt: IsoDateTimeSchema,
    config: UpyourleadsTenantConfigSchema,
    initialLeads: z.array(LeadStateSchema),
    dialogueArchetypeIds: z.array(IdSchema).min(1),
    progression: z.array(ProgressionStageSchema).min(1),
  })
  .superRefine((p, ctx) => {
    const concessions = new Set(p.config.concessions.map((c) => c.id));
    const members = new Set(p.config.team.map((m) => m.id));
    const infomediaries = new Set(p.config.infomediaries.map((i) => i.id));
    const sviOf = (infomediaryId: string) => p.config.svi.find((s) => s.infomediaryIds.includes(infomediaryId))?.id ?? null;
    const ids = p.initialLeads.map((l) => l.id);
    if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", message: "ID de lead en double", path: ["initialLeads"] });
    const start = Date.parse(p.simulationStartAt);
    p.initialLeads.forEach((l, i) => {
      const path = ["initialLeads", i];
      if (Date.parse(l.receivedAt) > start || l.journal.some((e) => Date.parse(e.at) > start)) {
        ctx.addIssue({ code: "custom", message: `Lead ${l.id} : événement postérieur au début de simulation`, path });
      }
      if (!concessions.has(l.concessionId)) ctx.addIssue({ code: "custom", message: `Concession inconnue : ${l.concessionId}`, path });
      if (l.assignedMemberId && !members.has(l.assignedMemberId)) ctx.addIssue({ code: "custom", message: `Membre inconnu : ${l.assignedMemberId}`, path });
      if (!infomediaries.has(l.campaign.infomediaryId)) ctx.addIssue({ code: "custom", message: `Infomédiaire inconnu : ${l.campaign.infomediaryId}`, path });
      if (!infomediaries.has(l.pedestrian.portalInfomediaryId)) ctx.addIssue({ code: "custom", message: `Portail inconnu : ${l.pedestrian.portalInfomediaryId}`, path });
      const expectedSvi = sviOf(l.campaign.infomediaryId);
      if ((l.svi?.sviId ?? null) !== expectedSvi) {
        ctx.addIssue({ code: "custom", message: `Lead ${l.id} : bloc SVI attendu ${expectedSvi ?? "absent"} (infomédiaire ${l.campaign.infomediaryId})`, path: [...path, "svi"] });
      }
      for (const e of l.journal) {
        if (e.actor.kind === "USER" && !members.has(e.actor.memberId)) ctx.addIssue({ code: "custom", message: `Acteur inconnu : ${e.actor.memberId}`, path });
      }
    });
  });
export type ScenarioPreset = z.infer<typeof ScenarioPresetSchema>;
export type ScenarioPresetInput = z.input<typeof ScenarioPresetSchema>;

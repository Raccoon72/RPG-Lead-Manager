import { z } from "zod";
import { IdSchema, ReceptivitySchema, UniversSchema } from "./common";

/**
 * Archétypes clients du widget d'appel « Écoute Active » (non bloquant).
 * Un appel décroché propose exactement 3 postures commerciales ;
 * une messagerie vocale exige un combo omnicanal.
 */

export const CallOutcomeSchema = z.enum(["RDV", "RAPPEL", "PROPOSITION", "PERTE"]);

export const CoachingSkillSchema = z.enum([
  "VENDRE_LE_RDV",
  "REBOND_STOCK",
  "PERSEVERANCE_OMNICANALE",
  "DISCIPLINE_AGENDA",
  "ECOUTE_ACTIVE",
  "TRAITEMENT_OBJECTION",
  "PROTOCOLE_DONNEUR_ORDRES",
]);
export type CoachingSkill = z.infer<typeof CoachingSkillSchema>;

export const PostureSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  sellerLine: z.string().min(1),
  clientReply: z.string().min(1),
  outcome: CallOutcomeSchema,
  receptivityAfter: ReceptivitySchema,
  composureDelta: z.number().int().min(-30).max(30),
  scoreDelta: z.number().int(),
  skill: CoachingSkillSchema,
  debrief: z.string().min(1),
});

const ArchetypeBase = z.object({
  id: IdSchema,
  label: z.string().min(1),
  univers: z.array(UniversSchema).min(1),
  context: z.string().min(1),
  initialReceptivity: ReceptivitySchema,
});

export const OmnichannelStepSchema = z.enum(["APPEL", "MESSAGE_VOCAL", "SMS", "EMAIL", "RAPPEL_PLANIFIE"]);

export const DialogueArchetypeSchema = z.discriminatedUnion("kind", [
  ArchetypeBase.extend({
    kind: z.literal("LIVE_CALL"),
    clientOpening: z.string().min(1),
    postures: z.array(PostureSchema).length(3),
    bestPostureId: z.string().min(1),
  }),
  ArchetypeBase.extend({
    kind: z.literal("VOICEMAIL"),
    voicemailGreeting: z.string().min(1),
    /** Combo minimal attendu (ordre libre) pour ne pas perdre le lead. */
    requiredCombo: z.array(OmnichannelStepSchema).min(2),
    /** Fenêtre simulée pour compléter le combo. */
    comboWindowMinutes: z.number().int().positive(),
    successDebrief: z.string().min(1),
    failureDebrief: z.string().min(1),
  }),
]).superRefine((a, ctx) => {
  if (a.kind === "LIVE_CALL") {
    const ids = a.postures.map((p) => p.id);
    if (new Set(ids).size !== ids.length) ctx.addIssue({ code: "custom", message: "Postures en double", path: ["postures"] });
    if (!ids.includes(a.bestPostureId)) ctx.addIssue({ code: "custom", message: "bestPostureId inconnu", path: ["bestPostureId"] });
  } else if (new Set(a.requiredCombo).size !== a.requiredCombo.length) {
    ctx.addIssue({ code: "custom", message: "Étape de combo en double", path: ["requiredCombo"] });
  }
});
export type DialogueArchetype = z.infer<typeof DialogueArchetypeSchema>;

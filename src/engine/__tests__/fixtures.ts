import { PLAQUE_PACA_DETOX } from "../../presets/plaque-paca-detox";
import type { LeadState } from "../../schemas/lead-state";
import type { UpyourleadsTenantConfig } from "../../schemas/upyourleads-config";

export const TZ = "Europe/Paris";
export const t = (iso: string) => Date.parse(iso);
export const config = (): UpyourleadsTenantConfig => structuredClone(PLAQUE_PACA_DETOX.config);
export const leads = (): LeadState[] => structuredClone(PLAQUE_PACA_DETOX.initialLeads);
export const lead = (id: number): LeadState => leads().find((l) => l.id === id)!;
export const HOURS = config().concessions[0]!.openingHours;

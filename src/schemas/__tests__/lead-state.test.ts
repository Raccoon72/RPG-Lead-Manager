import { describe, expect, it } from "vitest";
import { LeadStateSchema, type LeadState } from "../lead-state";
import { PLAQUE_PACA_DETOX, SCHOOL_LEAD_ID } from "../../presets/plaque-paca-detox";

const school = (): LeadState => structuredClone(PLAQUE_PACA_DETOX.initialLeads.find((l) => l.id === SCHOOL_LEAD_ID)!);
const messages = (lead: unknown) => {
  const r = LeadStateSchema.safeParse(lead);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe("LeadStateSchema", () => {
  it("accepte la fiche école #3918279", () => {
    expect(messages(school())).toEqual([]);
  });

  it("n'accepte que NC / HOT / WARM / COLD en réceptivité", () => {
    const lead = school() as unknown as { client: { receptivity: string } };
    lead.client.receptivity = "TIEDE";
    expect(messages(lead).length).toBeGreaterThan(0);
  });

  it("verrouille obligatoirement un lead évaporé", () => {
    const lead = school();
    lead.status = "EVAPORE";
    lead.pedestrian.lane = "EVAPORATED";
    lead.pedestrian.evaporatedAt = "2026-03-10T12:30:00+01:00";
    expect(messages(lead).join()).toMatch(/verrouillé/);
    lead.isAccessibleInLms = false;
    expect(messages(lead)).toEqual([]);
  });

  it("synchronise le badge [S] du piéton avec la fiche", () => {
    const lead = school();
    lead.pedestrian.sufferingBadge = false;
    expect(messages(lead).join()).toMatch(/badge \[S\]/);
  });

  it("refuse une souffrance SUR_RAPPEL sans rappel", () => {
    const lead = school();
    lead.callbacks = [];
    expect(messages(lead).join()).toMatch(/SUR_RAPPEL sans rappel/);
  });

  it("exige le bloc REPRISE quand Reprise = Oui", () => {
    const lead = school();
    lead.tradeIn = null;
    expect(messages(lead).join()).toMatch(/REPRISE/);
  });

  it("exige un journal trié du plus récent au plus ancien", () => {
    const lead = school();
    lead.journal.reverse();
    expect(messages(lead).join()).toMatch(/journal/);
  });
});

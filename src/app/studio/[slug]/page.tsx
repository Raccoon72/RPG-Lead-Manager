import Link from "next/link";
import { PLAQUE_PACA_DETOX, ONBOARDING_JUNIOR } from "@/presets";
import type { ScenarioPreset } from "@/schemas/scenario-preset";

const REGISTRY: Record<string, ScenarioPreset> = {
  "plaque-paca-detox": PLAQUE_PACA_DETOX,
  "onboarding-junior": ONBOARDING_JUNIOR,
};

export default async function StudioSlugPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const preset = REGISTRY[slug];

  if (!preset) {
    return (
      <main className="min-h-screen flex items-center justify-center p-8" style={{ background: "#F4F5F7" }}>
        <div className="text-center">
          <div className="text-sm text-gray-500 mb-4">Scénario introuvable : {slug}</div>
          <Link href="/studio" className="text-sm font-semibold" style={{ color: "#E94E77" }}>← Retour Studio</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen p-8" style={{ background: "#F4F5F7" }}>
      <div className="max-w-4xl mx-auto">
        <Link href="/studio" className="text-xs font-semibold flex items-center gap-1 mb-6" style={{ color: "#E94E77" }}>
          ← Studio CSM
        </Link>
        <div className="bg-white rounded-xl border p-6 mb-4" style={{ borderColor: "#E5E7EB" }}>
          <div className="font-bold text-lg mb-1" style={{ color: "#132238" }}>{preset.label}</div>
          <div className="text-sm text-gray-500 mb-4">{preset.description}</div>
          <div className="flex gap-3 text-xs text-gray-400">
            <span>{preset.config.concessions.length} concession(s)</span>
            <span>·</span>
            <span>{preset.config.team.length} membres</span>
            <span>·</span>
            <span>{preset.initialLeads.length} lead(s) initial</span>
          </div>
        </div>
        <div className="rounded-xl border p-6 text-center" style={{ borderColor: "#E5E7EB", background: "white" }}>
          <div className="text-sm text-gray-400">Studio complet — disponible en Jalon 5</div>
          <div className="text-xs text-gray-300 mt-1">Concessions · Infomédiaires · Matrice · Parcours · Équipe</div>
        </div>
      </div>
    </main>
  );
}

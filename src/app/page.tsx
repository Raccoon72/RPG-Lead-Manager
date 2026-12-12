import Link from "next/link";
import { PLAQUE_PACA_DETOX, ONBOARDING_JUNIOR } from "@/presets";

const PRESETS = [PLAQUE_PACA_DETOX, ONBOARDING_JUNIOR];

export default function Home() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center p-8" style={{ background: "#F4F5F7" }}>
      <div className="mb-8 text-center">
        <div className="flex items-center justify-center gap-2 mb-2">
          <span className="text-3xl font-bold" style={{ color: "#132238" }}>Lead Manager</span>
          <span className="text-sm px-2 py-0.5 rounded-full text-white font-semibold" style={{ background: "#E94E77" }}>RPG</span>
        </div>
        <p className="text-gray-500 text-sm">Simulateur de formation</p>
      </div>

      <div className="grid grid-cols-1 gap-4 w-full max-w-sm">
        {PRESETS.map((p) => (
          <Link
            key={p.id}
            href={`/play/${p.id}`}
            className="block bg-white rounded-xl border border-gray-200 shadow-sm p-5 hover:shadow-md transition-shadow"
          >
            <div className="font-semibold text-sm mb-1" style={{ color: "#132238" }}>{p.label}</div>
            <div className="text-xs text-gray-500 mb-3">{p.description}</div>
            <div className="flex gap-2 text-[10px] text-gray-400">
              <span>{p.config.concessions.length} concession(s)</span>
              <span>·</span>
              <span>{p.initialLeads.length} lead(s)</span>
              <span>·</span>
              <span>{p.mode === "DETOX_SENIOR" ? "Detox Senior" : "Onboarding Junior"}</span>
            </div>
          </Link>
        ))}
      </div>
    </main>
  );
}

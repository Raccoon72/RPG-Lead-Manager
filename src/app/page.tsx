import { ONBOARDING_JUNIOR, PLAQUE_PACA_DETOX } from "@/presets";

/** Page technique du Jalon 1 : aucune interface de jeu, seulement la preuve que les presets se chargent. */
export default function Home() {
  return (
    <main>
      <h1>Upyourleads RPG — Jalon 1</h1>
      <ul>
        {[PLAQUE_PACA_DETOX, ONBOARDING_JUNIOR].map((p) => (
          <li key={p.id}>
            {p.label} : {p.config.concessions.length} concession(s), {p.initialLeads.length} lead(s)
          </li>
        ))}
      </ul>
    </main>
  );
}

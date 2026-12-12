"use client";

import { use } from "react";
import Link from "next/link";
import { useGameStore, getPreset } from "@/store/game-store";
import { useParams } from "next/navigation";

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function badgesForScore(score: number): { label: string; color: string; earned: boolean }[] {
  return [
    { label: "Premier rappel", color: "#9B7EDE", earned: score >= 20 },
    { label: "RDV planifié", color: "#5D9CEC", earned: score >= 100 },
    { label: "Chasseur de leads", color: "#1496B7", earned: score >= 300 },
    { label: "Zéro évaporation", color: "#58C496", earned: score >= 500 },
    { label: "Expert Upyourleads", color: "#E94E77", earned: score >= 1000 },
    { label: "Champion Plaque", color: "#132238", earned: score >= 2000 },
  ];
}

function CoachingTip({ score }: { score: number }) {
  if (score < 20) return <p className="text-sm text-gray-600">Commencez par ouvrir un lead et poser un rappel — c&apos;est la première étape du réflexe digital.</p>;
  if (score < 100) return <p className="text-sm text-gray-600">Vous avez posé vos premiers rappels. Passez à l&apos;étape suivante : convertir un appel en rendez-vous.</p>;
  if (score < 300) return <p className="text-sm text-gray-600">Bon rythme ! Pensez à consulter le stock pour proposer un véhicule disponible à chaque appel.</p>;
  if (score < 500) return <p className="text-sm text-gray-600">Excellente maîtrise des rappels et RDV. Surveillez la rue : aucun lead ne doit s&apos;évaporer.</p>;
  return <p className="text-sm text-gray-600">Performance exemplaire. Partagez vos bonnes pratiques avec l&apos;équipe.</p>;
}

/* -------------------------------------------------------------------------- */
/* Page Hub Joueur                                                            */
/* -------------------------------------------------------------------------- */

export default function HubPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;

  const session = useGameStore((s) => s.session);
  const gameState = useGameStore((s) => s.gameState);
  const preset = getPreset(slug);

  if (!preset) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: "#F4F5F7" }}>
        <div className="text-center">
          <div className="text-sm text-gray-500 mb-4">Scénario introuvable</div>
          <Link href="/" className="text-sm font-semibold" style={{ color: "#E94E77" }}>← Accueil</Link>
        </div>
      </div>
    );
  }

  if (!session || !gameState) {
    return (
      <div className="min-h-screen flex items-center justify-center" style={{ background: "#F4F5F7" }}>
        <div className="text-center bg-white rounded-xl border p-8 max-w-sm" style={{ borderColor: "#E5E7EB" }}>
          <div className="text-2xl mb-3">🎮</div>
          <div className="font-semibold text-sm mb-2" style={{ color: "#132238" }}>Aucune session en cours</div>
          <div className="text-xs text-gray-500 mb-4">Connectez-vous pour accéder au hub</div>
          <Link
            href={`/play/${slug}`}
            className="block w-full py-2.5 rounded-lg text-sm font-semibold text-white text-center"
            style={{ background: "#132238" }}
          >
            Se connecter
          </Link>
        </div>
      </div>
    );
  }

  const member = preset.config.team.find((m) => m.id === session.memberId);
  const concession = preset.config.concessions.find((c) => c.id === session.concessionId);
  const badges = badgesForScore(gameState.score);
  const earnedCount = badges.filter((b) => b.earned).length;
  const currentStage = preset.progression[gameState.stageIndex];

  /* Coupe Inter-Concessions : classement simulé à partir de l'équipe */
  const concessionScores = preset.config.concessions.map((c, i) => {
    const isCurrentConcession = c.id === session.concessionId;
    const seed = c.id.split("").reduce((a, ch) => a + ch.charCodeAt(0), 0);
    const fakeScore = isCurrentConcession ? gameState.score : (seed * 37 + 150 + i * 80) % 800 + 100;
    return { label: c.label, score: fakeScore, isCurrent: isCurrentConcession };
  }).sort((a, b) => b.score - a.score);

  return (
    <div className="min-h-screen" style={{ background: "#F4F5F7" }}>
      {/* Header */}
      <div className="bg-white border-b" style={{ borderColor: "#E5E7EB" }}>
        <div className="max-w-2xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center text-white font-bold text-sm"
              style={{ background: "#132238" }}
            >
              {member?.displayName.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase() ?? "?"}
            </div>
            <div>
              <div className="font-semibold text-sm" style={{ color: "#132238" }}>{member?.displayName ?? session.memberId}</div>
              <div className="text-xs text-gray-400">{concession?.label ?? session.concessionId} · {preset.label}</div>
            </div>
          </div>
          <Link
            href={`/play/${slug}/game`}
            className="px-4 py-2 rounded-lg text-sm font-semibold text-white"
            style={{ background: "#E94E77" }}
          >
            Reprendre le jeu →
          </Link>
        </div>
      </div>

      <div className="max-w-2xl mx-auto px-6 py-6 space-y-4">

        {/* Statistiques de session */}
        <div className="grid grid-cols-3 gap-3">
          {[
            { label: "Score", value: gameState.score.toLocaleString("fr-FR"), color: "#E94E77" },
            { label: "Commission", value: `${gameState.commissionEur.toLocaleString("fr-FR")} €`, color: "#58C496" },
            { label: "Sang-Froid", value: `${Math.round(gameState.composure.composure)} %`, color: "#1496B7" },
          ].map(({ label, value, color }) => (
            <div key={label} className="bg-white rounded-xl border p-4 text-center" style={{ borderColor: "#E5E7EB" }}>
              <div className="text-xs text-gray-400 mb-1">{label}</div>
              <div className="text-xl font-bold" style={{ color }}>{value}</div>
            </div>
          ))}
        </div>

        {/* Mission en cours */}
        {currentStage && (
          <div className="bg-white rounded-xl border p-5" style={{ borderColor: "#E5E7EB" }}>
            <div className="flex items-center justify-between mb-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-gray-400">Mission en cours</div>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full text-white" style={{ background: "#1496B7" }}>
                Palier {gameState.stageIndex + 1}/{preset.progression.length}
              </span>
            </div>
            <div className="font-semibold text-sm mb-1" style={{ color: "#132238" }}>{currentStage.label}</div>
            <p className="text-xs text-gray-600">{currentStage.objective}</p>
            <div className="mt-3 w-full bg-gray-100 rounded-full h-1.5">
              <div
                className="h-1.5 rounded-full transition-all"
                style={{ background: "#1496B7", width: `${Math.min(100, (gameState.score / 500) * 100)}%` }}
              />
            </div>
          </div>
        )}

        {/* Badges */}
        <div className="bg-white rounded-xl border p-5" style={{ borderColor: "#E5E7EB" }}>
          <div className="flex items-center justify-between mb-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-gray-400">Badges</div>
            <span className="text-xs text-gray-500">{earnedCount}/{badges.length} obtenus</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {badges.map((b) => (
              <div
                key={b.label}
                className="rounded-lg p-3 text-center transition-opacity"
                style={{
                  background: b.earned ? "#F9FAFB" : "#F3F4F6",
                  border: `1px solid ${b.earned ? b.color + "40" : "#E5E7EB"}`,
                  opacity: b.earned ? 1 : 0.4,
                }}
              >
                <div className="text-lg mb-1">{b.earned ? "🏅" : "🔒"}</div>
                <div
                  className="text-[9px] font-semibold leading-tight"
                  style={{ color: b.earned ? b.color : "#9CA3AF" }}
                >
                  {b.label}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Conseil coaching */}
        <div className="bg-white rounded-xl border p-5" style={{ borderColor: "#E5E7EB" }}>
          <div className="text-xs font-semibold uppercase tracking-wider text-gray-400 mb-2">Conseil coaching</div>
          <CoachingTip score={gameState.score} />
        </div>

        {/* Coupe Inter-Concessions */}
        <div className="bg-white rounded-xl border p-5" style={{ borderColor: "#E5E7EB" }}>
          <div className="flex items-center gap-2 mb-3">
            <div className="text-xs font-semibold uppercase tracking-wider text-gray-400">Coupe Inter-Concessions</div>
            <span className="text-[9px] text-gray-300">(simulation)</span>
          </div>
          <div className="space-y-2">
            {concessionScores.map((c, i) => (
              <div
                key={c.label}
                className="flex items-center gap-3 py-2 rounded-lg px-3"
                style={{ background: c.isCurrent ? "#F0F4FF" : "transparent", border: c.isCurrent ? "1px solid #C7D7FE" : "none" }}
              >
                <span
                  className="text-xs font-bold w-5 text-center"
                  style={{ color: i === 0 ? "#F59E0B" : i === 1 ? "#6B7280" : i === 2 ? "#B45309" : "#9CA3AF" }}
                >
                  {i + 1}
                </span>
                <div className="flex-1">
                  <div className="text-xs font-medium" style={{ color: c.isCurrent ? "#132238" : "#374151" }}>
                    {c.label} {c.isCurrent && <span className="text-[9px] text-blue-500">(vous)</span>}
                  </div>
                </div>
                <span className="text-xs font-semibold" style={{ color: "#132238" }}>{c.score.toLocaleString("fr-FR")} pts</span>
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}

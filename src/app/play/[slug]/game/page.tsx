"use client";

import { useEffect, useRef } from "react";
import { useRouter, useParams } from "next/navigation";
import { useGameStore } from "@/store/game-store";
import GameScreen from "@/components/GameScreen";

export default function GamePage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const session = useGameStore((s) => s.session);
  const gameState = useGameStore((s) => s.gameState);
  const tick = useGameStore((s) => s.tick);

  const lastRealMs = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!session || session.slug !== params.slug || !gameState) {
      router.replace(`/play/${params.slug}`);
    }
  }, [session, gameState, params.slug, router]);

  /* Boucle de simulation */
  useEffect(() => {
    function loop(now: number) {
      if (lastRealMs.current !== null) {
        tick(now - lastRealMs.current, now);
      }
      lastRealMs.current = now;
      rafRef.current = requestAnimationFrame(loop);
    }
    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [tick]);

  if (!session || !gameState) return null;

  return <GameScreen />;
}

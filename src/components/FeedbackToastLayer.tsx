"use client";

import { useEffect } from "react";
import { useGameStore } from "@/store/game-store";

export default function FeedbackToastLayer() {
  const toasts = useGameStore((s) => s.gameState?.toasts ?? []);
  const dismissToast = useGameStore((s) => s.dismissToast);

  return (
    <div className="fixed top-14 right-4 z-50 flex flex-col gap-2 pointer-events-none">
      {toasts.map((t) => (
        <ToastItem key={t.id} toast={t} onDismiss={() => dismissToast(t.id)} />
      ))}
    </div>
  );
}

function ToastItem({ toast, onDismiss }: { toast: { id: string; type: string; label: string; amountEur?: number; scorePoints?: number }; onDismiss: () => void }) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, 3500);
    return () => clearTimeout(timer);
  }, [onDismiss]);

  const isCommission = toast.type === "COMMISSION";
  const isEvap = toast.type === "EVAPORATION";

  return (
    <div
      className="rounded-xl px-4 py-2.5 shadow-lg pointer-events-auto flex items-center gap-3 text-sm font-medium animate-bounce"
      style={{
        background: isEvap ? "#FEE2E2" : "#DCFCE7",
        color: isEvap ? "#991B1B" : "#166534",
        border: `1px solid ${isEvap ? "#FECACA" : "#BBF7D0"}`,
        animationDuration: "0.4s",
        animationIterationCount: "1",
      }}
    >
      <span className="text-base">{isEvap ? "🔒" : "✅"}</span>
      <span>{toast.label}</span>
      {isCommission && toast.amountEur && (
        <span className="ml-auto font-bold text-base" style={{ color: "#15803D" }}>
          +{toast.amountEur} €
        </span>
      )}
      {isCommission && toast.scorePoints && !toast.amountEur && (
        <span className="ml-auto font-bold text-xs" style={{ color: "#15803D" }}>
          +{toast.scorePoints} pts
        </span>
      )}
    </div>
  );
}

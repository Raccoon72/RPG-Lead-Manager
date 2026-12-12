"use client";

import { useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useGameStore } from "@/store/game-store";

export default function FeedbackToastLayer() {
  const toasts = useGameStore((s) => s.gameState?.toasts ?? []);
  const dismissToast = useGameStore((s) => s.dismissToast);

  return (
    <div className="fixed top-14 right-4 z-[200] flex flex-col gap-2 pointer-events-none" style={{ maxWidth: 320 }}>
      <AnimatePresence>
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={() => dismissToast(t.id)} />
        ))}
      </AnimatePresence>
    </div>
  );
}

function ToastItem({
  toast,
  onDismiss,
}: {
  toast: { id: string; type: string; label: string; amountEur?: number; scorePoints?: number };
  onDismiss: () => void;
}) {
  useEffect(() => {
    const timer = setTimeout(onDismiss, toast.type === "EVAPORATION" ? 5000 : 3500);
    return () => clearTimeout(timer);
  }, [onDismiss, toast.type]);

  if (toast.type === "EVAPORATION") {
    return (
      <motion.div
        initial={{ x: 80, opacity: 0, scale: 0.9 }}
        animate={{ x: 0, opacity: 1, scale: 1 }}
        exit={{ x: 80, opacity: 0 }}
        transition={{ type: "spring", damping: 18, stiffness: 200 }}
        className="rounded-2xl shadow-xl pointer-events-auto overflow-hidden"
        style={{ background: "#1A0A0A", border: "1px solid #7F1D1D" }}
      >
        {/* Barre rouge d'urgence */}
        <div style={{ height: 3, background: "#E94E77" }} />
        <div className="px-4 py-3">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-lg">🔒</span>
            <span className="text-xs font-bold uppercase tracking-wider" style={{ color: "#FCA5A5" }}>
              Parti chez la concurrence
            </span>
          </div>
          <div className="text-sm font-semibold text-white mb-2">{toast.label}</div>
          {toast.amountEur && (
            <div
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-base font-black"
              style={{ background: "rgba(239,68,68,0.2)", color: "#F87171" }}
            >
              <span>−{toast.amountEur.toLocaleString("fr-FR")} €</span>
              <span className="text-xs font-normal opacity-70">de marge perdue</span>
            </div>
          )}
        </div>
      </motion.div>
    );
  }

  if (toast.type === "COMMISSION") {
    return (
      <motion.div
        initial={{ x: 80, opacity: 0, scale: 0.9 }}
        animate={{ x: 0, opacity: 1, scale: 1 }}
        exit={{ x: 80, opacity: 0 }}
        transition={{ type: "spring", damping: 18, stiffness: 200 }}
        className="rounded-2xl shadow-xl pointer-events-auto px-4 py-3"
        style={{ background: "#052E16", border: "1px solid #166534" }}
      >
        <div className="flex items-center gap-3">
          <span className="text-xl">✅</span>
          <div>
            <div className="text-xs font-bold uppercase tracking-wider" style={{ color: "#86EFAC" }}>
              Action réussie
            </div>
            <div className="text-sm text-white font-medium">{toast.label}</div>
          </div>
          {toast.amountEur && (
            <div className="ml-auto text-lg font-black" style={{ color: "#4ADE80" }}>
              +{toast.amountEur} €
            </div>
          )}
          {!toast.amountEur && toast.scorePoints && (
            <div className="ml-auto text-sm font-black" style={{ color: "#4ADE80" }}>
              +{toast.scorePoints} pts
            </div>
          )}
        </div>
      </motion.div>
    );
  }

  // INFO
  return (
    <motion.div
      initial={{ x: 80, opacity: 0 }}
      animate={{ x: 0, opacity: 1 }}
      exit={{ x: 80, opacity: 0 }}
      transition={{ type: "spring", damping: 20 }}
      className="rounded-xl shadow-lg pointer-events-auto px-4 py-2.5 flex items-center gap-2 text-sm"
      style={{ background: "white", border: "1px solid #E5E7EB", color: "#374151" }}
    >
      <span>ℹ️</span>
      <span>{toast.label}</span>
    </motion.div>
  );
}

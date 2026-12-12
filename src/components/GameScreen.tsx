"use client";

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, List } from "lucide-react";
import { useGameStore } from "@/store/game-store";
import RpgTopBar from "./game-layout/RpgTopBar";
import DealershipScene from "./dealership/DealershipScene";
import TemptationDock from "./digital-street/TemptationDock";
import CRMSidebar from "./crm/CRMSidebar";
import CRMTopBar from "./crm/CRMTopBar";
import LeadListView from "./upyourleads-ui/LeadListView";
import LeadDetailView from "./upyourleads-ui/LeadDetailView";
import DashboardView from "./upyourleads-ui/DashboardView";
import CallWidget from "./call-widget/CallWidget";
import ManagerView from "./upyourleads-ui/ManagerView";
import FeedbackToastLayer from "./FeedbackToastLayer";
import MissionBriefingOverlay from "./MissionBriefingOverlay";

function CRMContent() {
  const activeView = useGameStore((s) => s.gameState?.activeView ?? "DASHBOARD");
  switch (activeView) {
    case "DASHBOARD":   return <DashboardView />;
    case "MY_TASKS":
    case "LEADS":       return <LeadListView />;
    case "LEAD_DETAIL": return <LeadDetailView />;
    default:            return <DashboardView />;
  }
}

export default function GameScreen() {
  const [crmOpen, setCrmOpen] = useState(false);
  const callWidgetLeadId = useGameStore((s) => s.gameState?.callWidgetLeadId ?? null);
  const managerMode = useGameStore((s) => s.gameState?.managerMode ?? false);
  const leads = useGameStore((s) => s.gameState?.leads ?? []);
  const activLeads = leads.filter((l) => l.pedestrian.lane !== "EVAPORATED").length;

  return (
    <div className="flex flex-col overflow-hidden" style={{ height: "100dvh" }}>
      <FeedbackToastLayer />
      <RpgTopBar />

      {managerMode ? (
        <ManagerView />
      ) : (
        /* ── Scène plein écran ─────────────────────────────────────────── */
        <div className="relative flex-1 overflow-hidden">
          <DealershipScene />
          <TemptationDock />

          {/* Bouton flottant "Dossiers" */}
          <button
            onClick={() => setCrmOpen(true)}
            className="absolute bottom-16 right-4 flex items-center gap-2 px-4 py-2.5 rounded-2xl text-sm font-bold shadow-lg z-30"
            style={{ background: "#132238", color: "white" }}
          >
            <List size={15} />
            Dossiers
            {activLeads > 0 && (
              <span
                className="w-5 h-5 rounded-full flex items-center justify-center text-white text-[10px] font-bold"
                style={{ background: "#E94E77" }}
              >
                {activLeads > 9 ? "9+" : activLeads}
              </span>
            )}
          </button>

          {/* Panel CRM — slide-up plein écran */}
          <AnimatePresence>
            {crmOpen && (
              <motion.div
                key="crm-panel"
                initial={{ y: "100%" }}
                animate={{ y: 0 }}
                exit={{ y: "100%" }}
                transition={{ type: "spring", damping: 30, stiffness: 240 }}
                className="absolute inset-0 flex flex-col z-50"
                style={{ background: "#F4F5F7" }}
              >
                {/* Header panel CRM */}
                <div
                  className="flex items-center justify-between px-4 py-3 border-b flex-shrink-0"
                  style={{ background: "#132238", borderColor: "rgba(255,255,255,0.1)" }}
                >
                  <span className="text-white font-bold text-sm">Dossiers leads</span>
                  <button
                    onClick={() => setCrmOpen(false)}
                    className="p-1.5 rounded-lg"
                    style={{ background: "rgba(255,255,255,0.1)" }}
                  >
                    <X size={16} color="white" />
                  </button>
                </div>

                {/* Contenu CRM */}
                <div className="flex flex-1 overflow-hidden">
                  <CRMSidebar />
                  <div className="flex flex-col flex-1 overflow-hidden">
                    <CRMTopBar />
                    <div className="flex-1 overflow-hidden relative bg-white">
                      <CRMContent />
                      {callWidgetLeadId !== null && <CallWidget />}
                      <MissionBriefingOverlay />
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

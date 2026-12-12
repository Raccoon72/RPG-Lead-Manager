"use client";

import { useGameStore } from "@/store/game-store";
import RpgTopBar from "./game-layout/RpgTopBar";
import DigitalStreet from "./digital-street/DigitalStreet";
import TemptationDock from "./digital-street/TemptationDock";
import UYLSidebar from "./upyourleads-ui/UYLSidebar";
import UYLTopBar from "./upyourleads-ui/UYLTopBar";
import LeadListView from "./upyourleads-ui/LeadListView";
import LeadDetailView from "./upyourleads-ui/LeadDetailView";
import DashboardView from "./upyourleads-ui/DashboardView";
import CallWidget from "./call-widget/CallWidget";
import ManagerView from "./upyourleads-ui/ManagerView";
import FeedbackToastLayer from "./FeedbackToastLayer";
import MissionBriefingOverlay from "./MissionBriefingOverlay";

function UYLContent() {
  const activeView = useGameStore((s) => s.gameState?.activeView ?? "DASHBOARD");

  switch (activeView) {
    case "DASHBOARD": return <DashboardView />;
    case "MY_TASKS":
    case "LEADS": return <LeadListView />;
    case "LEAD_DETAIL": return <LeadDetailView />;
    case "PLANNING":
      return (
        <div className="flex items-center justify-center h-full text-sm text-gray-400">
          Planning — disponible en Jalon 5
        </div>
      );
    case "OPPORTUNITIES":
      return (
        <div className="flex items-center justify-center h-full text-sm text-gray-400">
          Opportunités — disponible en Jalon 5
        </div>
      );
    case "EXCHANGES":
      return (
        <div className="flex items-center justify-center h-full text-sm text-gray-400">
          Mes échanges — disponible en Jalon 5
        </div>
      );
    default:
      return <DashboardView />;
  }
}

export default function GameScreen() {
  const callWidgetLeadId = useGameStore((s) => s.gameState?.callWidgetLeadId ?? null);
  const managerMode = useGameStore((s) => s.gameState?.managerMode ?? false);

  return (
    <div className="flex flex-col overflow-hidden" style={{ height: "100dvh" }}>
      <FeedbackToastLayer />
      {/* Barre RPG globale */}
      <RpgTopBar />

      {/* Zone haute : Rue des Infomédiaires (28vh) + dock Tentations */}
      <div className="relative flex-shrink-0" style={{ height: "calc(28vh + 48px)" }}>
        <DigitalStreet />
        <TemptationDock />
      </div>

      {/* Zone basse : mode Encadrant ou clone Upyourleads */}
      {managerMode ? (
        <ManagerView />
      ) : (
        <div className="flex flex-1 overflow-hidden" style={{ background: "#F4F5F7" }}>
          <UYLSidebar />
          <div className="flex flex-col flex-1 overflow-hidden">
            <UYLTopBar />
            <div className="flex-1 overflow-hidden relative bg-white">
              <UYLContent />
              {callWidgetLeadId !== null && <CallWidget />}
              <MissionBriefingOverlay />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

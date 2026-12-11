"use client";

import { useGameStore } from "@/store/game-store";
import UYLSidebar from "./UYLSidebar";
import UYLTopBar from "./UYLTopBar";
import ReportingView from "./ReportingView";
import StockView from "./StockView";
import AdminConcessionView from "./AdminConcessionView";

export default function ManagerView() {
  const activeView = useGameStore((s) => s.gameState?.activeView ?? "REPORTING");

  function renderContent() {
    switch (activeView) {
      case "REPORTING": return <ReportingView />;
      case "STOCK": return <StockView />;
      case "ADMIN_CONCESSION": return <AdminConcessionView />;
      default: return <ReportingView />;
    }
  }

  return (
    <div className="flex flex-1 overflow-hidden" style={{ background: "#F4F5F7" }}>
      <UYLSidebar />
      <div className="flex flex-col flex-1 overflow-hidden">
        <UYLTopBar />
        <div className="flex-1 overflow-hidden relative bg-white">
          {renderContent()}
        </div>
      </div>
    </div>
  );
}

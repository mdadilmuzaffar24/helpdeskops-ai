import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

import { AppShell } from "./components/AppShell";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { useAssistantChat } from "./hooks/useAssistantChat";
import { api } from "./lib/api";
import { PAGE_TRANSITION } from "./lib/motion";
import {
  type AppPreferences,
  applyThemeAndMotion,
  loadPreferences,
  savePreferences,
} from "./lib/preferences";
import { AgentInsightsPage } from "./pages/AgentInsightsPage";
import { AssistantPage } from "./pages/AssistantPage";
import { EmployeeServicesPage } from "./pages/EmployeeServicesPage";
import { EvaluationsPage } from "./pages/EvaluationsPage";
import { KnowledgeBasePage } from "./pages/KnowledgeBasePage";
import { OverviewPage } from "./pages/OverviewPage";
import { SettingsPage } from "./pages/SettingsPage";
import { SupportTicketsPage } from "./pages/SupportTicketsPage";
import type { NavPage } from "./types/api";

export default function App() {
  const [activePage, setActivePage] = useState<NavPage>("assistant");
  const [preferences, setPreferences] = useState<AppPreferences>(() => loadPreferences());
  const [systemHealthy, setSystemHealthy] = useState<boolean | null>(null);
  const [demoPrincipal, setDemoPrincipal] = useState<string>("E102");
  const [ticketRefreshToken, setTicketRefreshToken] = useState(0);

  // AssistantPage registers its live TTS auto-play handler only while mounted,
  // so navigating away or restoring history never triggers unexpected playback.
  const voiceAutoPlayRef = useRef<((messageId: string, safeAnswer: string) => void) | null>(null);

  const chat = useAssistantChat({
    onTicketCreated: () => setTicketRefreshToken((n) => n + 1),
    onVoiceAssistantReply: (messageId, safeAnswer) => {
      voiceAutoPlayRef.current?.(messageId, safeAnswer);
    },
  });

  useEffect(() => {
    applyThemeAndMotion(preferences);
    savePreferences(preferences);
  }, [preferences]);

  useEffect(() => {
    let active = true;
    const check = async () => {
      try {
        const ready = await api.getReady();
        if (active) setSystemHealthy(ready.httpStatus === 200 && ready.data.status === "ready");
      } catch {
        if (active) setSystemHealthy(false);
      }
      try {
        const me = await api.getEmployeeMe();
        if (active) setDemoPrincipal(me.authorized_employee_id);
      } catch {
        // keep default display badge until loaded
      }
    };
    void check();
    return () => {
      active = false;
    };
  }, []);

  const updatePreferences = (next: AppPreferences) => setPreferences(next);

  return (
    <MotionConfig reducedMotion={preferences.reducedMotion ? "always" : "user"}>
      <ErrorBoundary>
        <AppShell
          activePage={activePage}
          onNavigate={setActivePage}
          theme={preferences.theme}
          onToggleTheme={() =>
            updatePreferences({
              ...preferences,
              theme: preferences.theme === "light" ? "dark" : "light",
            })
          }
          collapsed={preferences.sidebarCollapsed}
          onToggleCollapse={() =>
            updatePreferences({
              ...preferences,
              sidebarCollapsed: !preferences.sidebarCollapsed,
            })
          }
          systemHealthy={systemHealthy}
          demoPrincipal={demoPrincipal}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={activePage}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={PAGE_TRANSITION}
              className="h-full"
            >
              {activePage === "overview" && <OverviewPage onNavigate={setActivePage} />}
              {activePage === "assistant" && (
                <AssistantPage
                  preferences={preferences}
                  chat={chat}
                  voiceAutoPlayRef={voiceAutoPlayRef}
                />
              )}
              {activePage === "knowledge" && <KnowledgeBasePage />}
              {activePage === "employee" && <EmployeeServicesPage />}
              {activePage === "tickets" && (
                <SupportTicketsPage refreshToken={ticketRefreshToken} />
              )}
              {activePage === "insights" && <AgentInsightsPage />}
              {activePage === "evaluations" && <EvaluationsPage />}
              {activePage === "settings" && (
                <SettingsPage preferences={preferences} onUpdate={updatePreferences} />
              )}
            </motion.div>
          </AnimatePresence>
        </AppShell>
      </ErrorBoundary>
    </MotionConfig>
  );
}

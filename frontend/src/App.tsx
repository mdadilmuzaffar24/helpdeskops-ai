import { useEffect, useState } from "react";

import { AppShell } from "./components/AppShell";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { api } from "./lib/api";
import {
  type AppPreferences,
  applyTheme,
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

  useEffect(() => {
    applyTheme(preferences.theme);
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
        // keep default display badge label until loaded
      }
    };
    void check();
    return () => {
      active = false;
    };
  }, []);

  const updatePreferences = (next: AppPreferences) => {
    setPreferences(next);
  };

  return (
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
        systemHealthy={systemHealthy}
        demoPrincipal={demoPrincipal}
      >
        {activePage === "overview" && <OverviewPage onNavigate={setActivePage} />}
        {activePage === "assistant" && (
          <AssistantPage
            preferences={preferences}
            onTicketCreated={() => setTicketRefreshToken((n) => n + 1)}
          />
        )}
        {activePage === "knowledge" && <KnowledgeBasePage />}
        {activePage === "employee" && <EmployeeServicesPage />}
        {activePage === "tickets" && <SupportTicketsPage refreshToken={ticketRefreshToken} />}
        {activePage === "insights" && <AgentInsightsPage />}
        {activePage === "evaluations" && <EvaluationsPage />}
        {activePage === "settings" && (
          <SettingsPage preferences={preferences} onUpdate={updatePreferences} />
        )}
      </AppShell>
    </ErrorBoundary>
  );
}

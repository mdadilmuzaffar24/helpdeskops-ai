import {
  Activity,
  BarChart3,
  BookOpen,
  ClipboardCheck,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  Ticket,
  UserCheck,
  X,
} from "lucide-react";
import { type ReactNode, useState } from "react";

import type { ThemeMode } from "../lib/preferences";
import type { NavPage } from "../types/api";

interface AppShellProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  systemHealthy: boolean | null;
  demoPrincipal: string;
  children: ReactNode;
}

const NAV_ITEMS: Array<{ id: NavPage; label: string; icon: typeof LayoutDashboard }> = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "assistant", label: "AI Assistant", icon: MessageSquare },
  { id: "knowledge", label: "Knowledge Base", icon: BookOpen },
  { id: "employee", label: "Employee Services", icon: UserCheck },
  { id: "tickets", label: "Support Tickets", icon: Ticket },
  { id: "insights", label: "Agent Insights", icon: Activity },
  { id: "evaluations", label: "Evaluations", icon: ClipboardCheck },
  { id: "settings", label: "Settings", icon: Settings },
];

const PAGE_TITLES: Record<NavPage, { title: string; subtitle: string }> = {
  overview: {
    title: "Overview",
    subtitle: "Live metrics across knowledge engine, agent runs, tickets, and infrastructure",
  },
  assistant: {
    title: "AI Service Desk Assistant",
    subtitle: "Ask HR & IT questions by text or voice with policy citations and MCP tools",
  },
  knowledge: {
    title: "Policy Knowledge Base",
    subtitle: "Browse and search indexed fictional HR & IT policies stored in Qdrant",
  },
  employee: {
    title: "Employee Services",
    subtitle: "Authorized profile and leave balances retrieved live via MCP",
  },
  tickets: {
    title: "Support Tickets",
    subtitle: "View and create HR/IT tickets persisted in PostgreSQL with PII redaction",
  },
  insights: {
    title: "Agent Insights",
    subtitle: "Actual LangGraph execution traces and MCP tool audit records",
  },
  evaluations: {
    title: "Evaluations",
    subtitle: "Recorded Phase 2 RAG and Phase 3 end-to-end agent evaluation snapshots",
  },
  settings: {
    title: "Settings",
    subtitle: "Appearance, browser speech synthesis preferences, and runtime info",
  },
};

export function AppShell({
  activePage,
  onNavigate,
  theme,
  onToggleTheme,
  systemHealthy,
  demoPrincipal,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const meta = PAGE_TITLES[activePage];

  const handleSelect = (page: NavPage) => {
    onNavigate(page);
    setMobileOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white shadow-sm">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
              HelpDeskOps AI
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Enterprise Service Desk
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 lg:hidden dark:hover:bg-slate-800"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              aria-current={active ? "page" : undefined}
              className={`flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm font-medium transition ${
                active
                  ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300"
                  : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 p-4 text-xs dark:border-slate-800">
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-200">
          <BarChart3 className="h-3.5 w-3.5 shrink-0" />
          <div className="min-w-0">
            <p className="font-semibold">Synthetic Demo Data</p>
            <p className="truncate text-[11px] opacity-90">Principal: {demoPrincipal} (fixed)</p>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex h-screen overflow-hidden bg-slate-50 dark:bg-slate-950">
      {/* Desktop sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-slate-200 bg-white lg:block dark:border-slate-800 dark:bg-slate-900">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-64 border-r border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-900">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex shrink-0 items-center justify-between gap-4 border-b border-slate-200 bg-white px-4 py-3 sm:px-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden dark:text-slate-300 dark:hover:bg-slate-800"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold text-slate-900 dark:text-white">
                {meta.title}
              </h1>
              <p className="hidden truncate text-xs text-slate-500 sm:block dark:text-slate-400">
                {meta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <span
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium sm:inline-flex ${
                systemHealthy === null
                  ? "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  : systemHealthy
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  systemHealthy === null
                    ? "bg-slate-400"
                    : systemHealthy
                      ? "bg-emerald-500"
                      : "bg-rose-500"
                }`}
              />
              {systemHealthy === null ? "Checking..." : systemHealthy ? "Stack Ready" : "Degraded"}
            </span>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
              className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </button>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}

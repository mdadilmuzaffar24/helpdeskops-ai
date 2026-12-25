import {
  Activity,
  BookOpen,
  ClipboardCheck,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  ShieldCheck,
  Sun,
  Ticket,
  UserCheck,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type ReactNode, useEffect, useState } from "react";

import { MODAL_TRANSITION, SPRING_NAV } from "../lib/motion";
import type { ThemeMode } from "../lib/preferences";
import type { NavPage } from "../types/api";

interface AppShellProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  systemHealthy: boolean | null;
  demoPrincipal: string;
  children: ReactNode;
}

const NAV_GROUPS: Array<{
  label: string;
  items: Array<{ id: NavPage; label: string; icon: typeof LayoutDashboard }>;
}> = [
  {
    label: "Workspace",
    items: [
      { id: "overview", label: "Overview", icon: LayoutDashboard },
      { id: "assistant", label: "AI Assistant", icon: MessageSquare },
    ],
  },
  {
    label: "Service Desk",
    items: [
      { id: "knowledge", label: "Knowledge Base", icon: BookOpen },
      { id: "employee", label: "Employee Services", icon: UserCheck },
      { id: "tickets", label: "Support Tickets", icon: Ticket },
    ],
  },
  {
    label: "Engineering",
    items: [
      { id: "insights", label: "Agent Insights", icon: Activity },
      { id: "evaluations", label: "Evaluations", icon: ClipboardCheck },
    ],
  },
  {
    label: "Preferences",
    items: [{ id: "settings", label: "Settings", icon: Settings }],
  },
];

const PAGE_TITLES: Record<NavPage, { title: string; subtitle: string }> = {
  overview: {
    title: "Overview",
    subtitle: "Live metrics across knowledge engine, agent runs, tickets, and infrastructure",
  },
  assistant: {
    title: "AI Assistant",
    subtitle: "Text & voice HR/IT service desk with grounded citations and MCP tools",
  },
  knowledge: {
    title: "Knowledge Base",
    subtitle: "Browse and semantically search indexed fictional HR & IT policies",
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
    subtitle: "Recorded LangGraph execution traces and PostgreSQL MCP tool audits",
  },
  evaluations: {
    title: "Evaluations",
    subtitle: "Recorded Phase 2 RAG and Phase 3 end-to-end agent evaluation snapshots",
  },
  settings: {
    title: "Settings",
    subtitle: "Theme, motion, browser speech synthesis, and runtime metadata",
  },
};

export function AppShell({
  activePage,
  onNavigate,
  theme,
  onToggleTheme,
  collapsed,
  onToggleCollapse,
  systemHealthy,
  demoPrincipal,
  children,
}: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const meta = PAGE_TITLES[activePage];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && mobileOpen) setMobileOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const handleSelect = (page: NavPage) => {
    onNavigate(page);
    setMobileOpen(false);
  };

  const renderSidebar = (isMobile: boolean) => {
    const isNarrow = !isMobile && collapsed;
    return (
      <div className="flex h-full flex-col">
        {/* Brand */}
        <div
          className={`flex h-16 shrink-0 items-center border-b border-[var(--border-subtle)] ${
            isNarrow ? "justify-center px-2" : "justify-between px-4"
          }`}
        >
          <button
            type="button"
            onClick={() => handleSelect("overview")}
            title="HelpDeskOps AI"
            className="flex cursor-pointer items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 rounded-lg"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-sm">
              <ShieldCheck className="h-5 w-5" />
            </div>
            {!isNarrow && (
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold tracking-tight text-slate-900 dark:text-white">
                  HelpDeskOps AI
                </p>
                <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                  HR &amp; IT Service Desk
                </p>
              </div>
            )}
          </button>

          {isMobile && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Close navigation"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        {/* Grouped Navigation */}
        <nav
          className="flex-1 space-y-5 overflow-y-auto px-2.5 py-4"
          aria-label="Primary navigation"
        >
          {NAV_GROUPS.map((group) => (
            <div key={group.label} className="space-y-1">
              {!isNarrow && (
                <p className="px-2.5 pb-1 text-[10px] font-semibold tracking-wider text-slate-400 uppercase dark:text-slate-500">
                  {group.label}
                </p>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelect(item.id)}
                    title={isNarrow ? item.label : undefined}
                    aria-label={isNarrow ? item.label : undefined}
                    aria-current={active ? "page" : undefined}
                    className={`relative flex w-full cursor-pointer items-center rounded-lg text-sm font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                      isNarrow ? "justify-center p-2.5" : "gap-2.5 px-2.5 py-2"
                    } ${
                      active
                        ? "text-indigo-700 dark:text-indigo-300"
                        : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/60 dark:hover:text-slate-100"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId={isMobile ? "activeNavMobile" : "activeNavDesktop"}
                        transition={SPRING_NAV}
                        className="absolute inset-0 rounded-lg bg-indigo-50 border border-indigo-200/70 dark:bg-indigo-950/60 dark:border-indigo-800/60"
                      />
                    )}
                    <Icon className="relative z-10 h-4 w-4 shrink-0" />
                    {!isNarrow && <span className="relative z-10 truncate">{item.label}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Bottom principal + collapse toggle */}
        <div className="space-y-2 border-t border-[var(--border-subtle)] p-3">
          {!isNarrow ? (
            <div className="rounded-lg border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
              <p className="font-semibold">Synthetic Demo Mode</p>
              <p className="mt-0.5 truncate opacity-85">
                Principal: <span className="font-mono font-medium">{demoPrincipal}</span> (fixed)
              </p>
            </div>
          ) : (
            <div
              title={`Synthetic Demo Principal: ${demoPrincipal}`}
              className="mx-auto flex h-8 w-8 items-center justify-center rounded-lg border border-amber-200/80 bg-amber-50 font-mono text-[10px] font-semibold text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200"
            >
              {demoPrincipal}
            </div>
          )}

          {!isMobile && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={isNarrow ? "Expand sidebar" : "Collapse sidebar"}
              aria-label={isNarrow ? "Expand sidebar" : "Collapse sidebar"}
              className={`flex w-full cursor-pointer items-center rounded-lg px-2 py-1.5 text-xs font-medium text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100 ${
                isNarrow ? "justify-center" : "gap-2"
              }`}
            >
              {isNarrow ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <>
                  <PanelLeftClose className="h-4 w-4" />
                  <span>Collapse</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-screen overflow-hidden bg-[var(--bg-main)]">
      {/* Desktop sidebar */}
      <aside
        className={`hd-sidebar hidden shrink-0 border-r transition-[width] duration-200 ease-out lg:block ${
          collapsed ? "w-[68px]" : "w-64"
        }`}
      >
        {renderSidebar(false)}
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={MODAL_TRANSITION}
              className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px]"
              onClick={() => setMobileOpen(false)}
            />
            <motion.aside
              initial={{ x: -272 }}
              animate={{ x: 0 }}
              exit={{ x: -272 }}
              transition={MODAL_TRANSITION}
              className="hd-sidebar relative z-10 w-64 border-r shadow-2xl"
            >
              {renderSidebar(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main content area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 shrink-0 items-center justify-between gap-4 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 sm:px-6">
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
              <h1 className="truncate text-base font-semibold tracking-tight text-slate-900 dark:text-white">
                {meta.title}
              </h1>
              <p className="hidden truncate text-xs text-slate-500 sm:block dark:text-slate-400">
                {meta.subtitle}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <span
              className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium sm:inline-flex ${
                systemHealthy === null
                  ? "border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  : systemHealthy
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/80 dark:bg-emerald-950/50 dark:text-emerald-300"
                    : "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/80 dark:bg-rose-950/50 dark:text-rose-300"
              }`}
              title="Live FastAPI /health/ready status"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  systemHealthy === null
                    ? "bg-slate-400"
                    : systemHealthy
                      ? "bg-emerald-500"
                      : "bg-rose-500"
                }`}
              />
              {systemHealthy === null ? "Checking" : systemHealthy ? "Services Ready" : "Degraded"}
            </span>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
              title={`Switch to ${theme === "light" ? "dark" : "light"} theme`}
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-slate-600 transition hover:bg-slate-100 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:text-slate-200 dark:hover:bg-slate-800"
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

import {
  Activity,
  BookOpen,
  CheckCircle2,
  Database,
  Layers,
  MessageSquare,
  RefreshCw,
  Server,
  Ticket,
  Wrench,
  XCircle,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { api } from "../lib/api";
import type {
  AgentStatsResponse,
  KnowledgeStatsResponse,
  NavPage,
  ReadinessResponse,
  TicketsListResponse,
} from "../types/api";

interface OverviewPageProps {
  onNavigate: (page: NavPage) => void;
}

export function OverviewPage({ onNavigate }: OverviewPageProps) {
  const [loading, setLoading] = useState(true);
  const [ready, setReady] = useState<{ httpStatus: number; data: ReadinessResponse } | null>(null);
  const [kStats, setKStats] = useState<KnowledgeStatsResponse | null>(null);
  const [aStats, setAStats] = useState<AgentStatsResponse | null>(null);
  const [tickets, setTickets] = useState<TicketsListResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [rRes, kRes, aRes, tRes] = await Promise.allSettled([
      api.getReady(),
      api.getKnowledgeStats(),
      api.getAgentStats(),
      api.getTickets(20),
    ]);

    if (rRes.status === "fulfilled") setReady(rRes.value);
    if (kRes.status === "fulfilled") setKStats(kRes.value);
    if (aRes.status === "fulfilled") setAStats(aRes.value);
    if (tRes.status === "fulfilled") setTickets(tRes.value);

    if (
      rRes.status === "rejected" &&
      kRes.status === "rejected" &&
      aRes.status === "rejected"
    ) {
      setError("Unable to load backend metrics. Verify the Docker Compose stack is running.");
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const totalDocs = kStats?.total_documents ?? 0;
  const hrDocs = kStats?.hr_documents ?? 0;
  const itDocs = kStats?.it_documents ?? 0;
  const hrPct = totalDocs > 0 ? Math.round((hrDocs / totalDocs) * 100) : 0;
  const itPct = totalDocs > 0 ? 100 - hrPct : 0;

  const openCount = tickets
    ? tickets.tickets.filter((t) => t.status === "open").length
    : 0;
  const inProgressCount = tickets
    ? tickets.tickets.filter((t) => t.status === "in_progress").length
    : 0;
  const activeTickets = tickets ? openCount + inProgressCount : null;

  const totalToolCalls = aStats
    ? Object.values(aStats.tool_calls_by_name).reduce((sum, n) => sum + n, 0)
    : null;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            Platform Snapshot
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Live values queried from FastAPI, Qdrant, and PostgreSQL. Observed latencies reflect
            actual requests, not SLA guarantees.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => onNavigate("assistant")}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Open Assistant
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Primary KPI cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">Policy Documents</span>
            <BookOpen className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {kStats ? kStats.total_documents : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {kStats ? `${kStats.total_chunks} indexed Qdrant chunks` : "Loading..."}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">Agent Requests</span>
            <Activity className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {aStats ? aStats.total_runs : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {aStats ? `Avg ${aStats.avg_processing_ms.toFixed(1)} ms observed` : "Loading..."}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">MCP Tool Calls</span>
            <Wrench className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {totalToolCalls !== null ? totalToolCalls : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {aStats ? `${Object.keys(aStats.tool_calls_by_name).length} tool types invoked` : "Loading..."}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
            <span className="text-xs font-medium">My Active Tickets</span>
            <Ticket className="h-4 w-4" />
          </div>
          <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">
            {activeTickets !== null ? activeTickets : "—"}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {tickets
              ? `${openCount} open, ${inProgressCount} in progress (of ${tickets.count})`
              : "Loading..."}
          </p>
        </div>
      </div>

      {/* Distribution & connectivity */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              HR &amp; IT Policy Distribution
            </h3>
          </div>
          <div className="mt-4 space-y-3">
            <div className="flex h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div className="bg-indigo-600 transition-all" style={{ width: `${hrPct}%` }} />
              <div className="bg-sky-500 transition-all" style={{ width: `${itPct}%` }} />
            </div>
            <div className="flex justify-between text-xs text-slate-600 dark:text-slate-300">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" />
                HR Policies: <strong>{hrDocs}</strong> ({hrPct}%)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-sky-500" />
                IT Policies: <strong>{itDocs}</strong> ({itPct}%)
              </span>
            </div>
            {kStats && (
              <p className="border-t border-slate-100 pt-3 font-mono text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                Model: {kStats.embedding_model} ({kStats.vector_dimension}-dim, {kStats.distance_metric})
              </p>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            System Connectivity
          </h3>
          <div className="mt-4 space-y-2.5">
            {[
              {
                name: "FastAPI Backend",
                icon: Server,
                ok: ready !== null,
                detail: ready ? `HTTP ${ready.httpStatus} · /health/ready` : "Checking...",
              },
              {
                name: "PostgreSQL 16",
                icon: Database,
                ok: ready?.data.checks.postgres?.status === "ok",
                detail: ready?.data.checks.postgres
                  ? `${ready.data.checks.postgres.detail} (${ready.data.checks.postgres.latency_ms?.toFixed(1)} ms)`
                  : "Checking...",
              },
              {
                name: "Qdrant Vector Store",
                icon: Activity,
                ok: ready?.data.checks.qdrant?.status === "ok",
                detail: ready?.data.checks.qdrant
                  ? `${ready.data.checks.qdrant.detail} (${ready.data.checks.qdrant.latency_ms?.toFixed(1)} ms)`
                  : "Checking...",
              },
            ].map((svc) => {
              const Icon = svc.icon;
              return (
                <div
                  key={svc.name}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-800/50"
                >
                  <div className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-100">
                    <Icon className="h-3.5 w-3.5 text-slate-500" />
                    {svc.name}
                  </div>
                  <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400">
                    <span className="hidden truncate font-mono sm:inline">{svc.detail}</span>
                    {svc.ok ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <XCircle className="h-4 w-4 text-rose-500" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Actual routes breakdown */}
      {aStats && Object.keys(aStats.runs_by_route).length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Recorded Agent Requests by Route
          </h3>
          <div className="mt-4 space-y-2.5">
            {Object.entries(aStats.runs_by_route).map(([route, count]) => {
              const pct = aStats.total_runs > 0 ? Math.round((count / aStats.total_runs) * 100) : 0;
              return (
                <div key={route} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-mono text-slate-700 dark:text-slate-200">{route}</span>
                    <span className="text-slate-500 dark:text-slate-400">{count} ({pct}%)</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div className="h-full rounded-full bg-indigo-500" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

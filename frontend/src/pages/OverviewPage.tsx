import {
  Activity,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Database,
  Layers,
  MessageSquare,
  RefreshCw,
  Route,
  Server,
  Ticket,
  Wrench,
  XCircle,
} from "lucide-react";
import { motion } from "motion/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { AnimatedNumber } from "../components/AnimatedNumber";
import { api } from "../lib/api";
import { CARD_TRANSITION, MOTION_TIMINGS } from "../lib/motion";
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

const CHART_COLORS = [
  "#6366F1", // indigo
  "#8B5CF6", // violet
  "#06B6D4", // cyan
  "#10B981", // emerald
  "#F59E0B", // amber
  "#EC4899", // pink
  "#64748B", // slate
  "#EF4444", // red
];

const STATUS_COLOR_MAP: Record<string, string> = {
  open: "#6366F1",
  in_progress: "#06B6D4",
  waiting_on_requester: "#F59E0B",
  resolved: "#10B981",
  closed: "#64748B",
};

function formatLabel(raw: string): string {
  return raw.replace(/_/g, " ");
}

function ChartTooltip({
  active,
  payload,
  label,
  unit = "",
}: {
  active?: boolean;
  payload?: Array<{ name?: string; value?: number; color?: string; payload?: { fill?: string } }>;
  label?: string;
  unit?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0];
  return (
    <div className="hd-surface rounded-lg px-3 py-2 text-xs shadow-lg">
      {label && <p className="mb-1 font-medium text-slate-900 dark:text-slate-100">{label}</p>}
      <p className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
        <span
          className="inline-block h-2 w-2 rounded-full"
          style={{ backgroundColor: item.payload?.fill ?? item.color ?? "#6366F1" }}
        />
        <span className="capitalize">{item.name ?? "Count"}:</span>
        <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
          {item.value}
          {unit}
        </strong>
      </p>
    </div>
  );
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

  const policyChartData = useMemo(
    () =>
      [
        { name: "HR Policies", value: hrDocs, fill: "#6366F1" },
        { name: "IT Policies", value: itDocs, fill: "#06B6D4" },
      ].filter((d) => d.value > 0),
    [hrDocs, itDocs],
  );

  const routeChartData = useMemo(() => {
    if (!aStats) return [];
    return Object.entries(aStats.runs_by_route)
      .sort((a, b) => b[1] - a[1])
      .map(([route, count], idx) => ({
        route,
        label: formatLabel(route),
        count,
        fill: CHART_COLORS[idx % CHART_COLORS.length],
      }));
  }, [aStats]);

  const ticketStatusData = useMemo(() => {
    if (!tickets) return [];
    const counts: Record<string, number> = {};
    for (const t of tickets.tickets) {
      counts[t.status] = (counts[t.status] ?? 0) + 1;
    }
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .map(([status, count]) => ({
        status,
        label: formatLabel(status),
        count,
        fill: STATUS_COLOR_MAP[status] ?? "#64748B",
      }));
  }, [tickets]);

  const services = [
    {
      name: "FastAPI Backend",
      icon: Server,
      ok: ready !== null,
      detail: ready ? `HTTP ${ready.httpStatus} · /health/ready` : "Checking…",
      latency: null as number | null,
    },
    {
      name: "PostgreSQL 16",
      icon: Database,
      ok: ready?.data.checks.postgres?.status === "ok",
      detail: ready?.data.checks.postgres?.detail ?? "Checking…",
      latency: ready?.data.checks.postgres?.latency_ms ?? null,
    },
    {
      name: "Qdrant Vector Store",
      icon: Activity,
      ok: ready?.data.checks.qdrant?.status === "ok",
      detail: ready?.data.checks.qdrant?.detail ?? "Checking…",
      latency: ready?.data.checks.qdrant?.latency_ms ?? null,
    },
  ];

  const allHealthy = services.every((s) => s.ok);
  const initialSkeleton = loading && !kStats && !aStats && !tickets;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Operations Overview
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Live aggregates queried from FastAPI, Qdrant, and PostgreSQL. Observed latencies
            reflect recorded requests only — not SLA guarantees or projected trends.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="hd-surface inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => onNavigate("assistant")}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 text-xs font-medium text-white shadow-sm transition hover:bg-indigo-700 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-950"
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Open Assistant
            <ArrowRight className="h-3.5 w-3.5 opacity-80" />
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {/* Primary KPI grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            key: "docs",
            label: "Policy Documents",
            icon: BookOpen,
            accent: "bg-indigo-50 text-indigo-600 dark:bg-indigo-950/70 dark:text-indigo-400",
            value: kStats ? <AnimatedNumber value={kStats.total_documents} /> : null,
            sub: kStats ? `${kStats.total_chunks} indexed Qdrant chunks` : "Unavailable",
            onClick: () => onNavigate("knowledge"),
          },
          {
            key: "runs",
            label: "Agent Requests",
            icon: Activity,
            accent: "bg-violet-50 text-violet-600 dark:bg-violet-950/70 dark:text-violet-400",
            value: aStats ? <AnimatedNumber value={aStats.total_runs} /> : null,
            sub: aStats
              ? `Avg ${aStats.avg_processing_ms.toFixed(1)} ms observed`
              : "Unavailable",
            onClick: () => onNavigate("insights"),
          },
          {
            key: "tools",
            label: "MCP Tool Calls",
            icon: Wrench,
            accent: "bg-cyan-50 text-cyan-600 dark:bg-cyan-950/70 dark:text-cyan-400",
            value: totalToolCalls !== null ? <AnimatedNumber value={totalToolCalls} /> : null,
            sub: aStats
              ? `${Object.keys(aStats.tool_calls_by_name).length} distinct tool names`
              : "Unavailable",
            onClick: () => onNavigate("insights"),
          },
          {
            key: "tickets",
            label: "My Active Tickets",
            icon: Ticket,
            accent: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/70 dark:text-emerald-400",
            value: activeTickets !== null ? <AnimatedNumber value={activeTickets} /> : null,
            sub: tickets
              ? `${openCount} open, ${inProgressCount} in progress (of ${tickets.count} loaded${tickets.count >= 20 ? ", max 20" : ""})`
              : "Unavailable",
            onClick: () => onNavigate("tickets"),
          },
        ].map((kpi, idx) => {
          const Icon = kpi.icon;
          return (
            <motion.button
              key={kpi.key}
              type="button"
              onClick={kpi.onClick}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ ...CARD_TRANSITION, delay: idx * MOTION_TIMINGS.stagger }}
              className="hd-surface group cursor-pointer rounded-xl p-5 text-left transition hover:-translate-y-0.5 hover:border-indigo-300 dark:hover:border-indigo-700/80"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {kpi.label}
                </span>
                <span className={`flex h-7 w-7 items-center justify-center rounded-lg ${kpi.accent}`}>
                  <Icon className="h-3.5 w-3.5" />
                </span>
              </div>
              {initialSkeleton ? (
                <div className="mt-3 space-y-2">
                  <div className="hd-skeleton h-7 w-16 rounded-md" />
                  <div className="hd-skeleton h-3 w-36 rounded" />
                </div>
              ) : (
                <>
                  <p className="mt-2.5 text-3xl font-semibold tracking-tight text-slate-900 dark:text-white">
                    {kpi.value ?? "—"}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{kpi.sub}</p>
                </>
              )}
            </motion.button>
          );
        })}
      </div>

      {/* Charts row 1: Policy Distribution + System Health */}
      <div className="grid gap-5 lg:grid-cols-2">
        {/* HR/IT Policy Distribution Donut */}
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...CARD_TRANSITION, delay: 0.14 }}
          className="hd-surface flex flex-col rounded-xl p-5"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Policy Knowledge Distribution
              </h3>
            </div>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {kStats ? `${totalDocs} docs` : "—"}
            </span>
          </div>

          {initialSkeleton ? (
            <div className="hd-skeleton mt-4 h-44 w-full rounded-lg" />
          ) : policyChartData.length === 0 ? (
            <div className="mt-4 flex h-44 items-center justify-center text-xs text-slate-500">
              No indexed policy documents found.
            </div>
          ) : (
            <div className="mt-3 grid flex-1 items-center gap-4 sm:grid-cols-[180px_1fr]">
              <div className="h-44 min-w-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={policyChartData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={72}
                      paddingAngle={3}
                      strokeWidth={0}
                      isAnimationActive={true}
                    >
                      {policyChartData.map((entry) => (
                        <Cell key={entry.name} fill={entry.fill} />
                      ))}
                    </Pie>
                    <Tooltip content={<ChartTooltip unit=" docs" />} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-3 text-xs">
                {policyChartData.map((item) => {
                  const pct = totalDocs > 0 ? Math.round((item.value / totalDocs) * 100) : 0;
                  return (
                    <div
                      key={item.name}
                      className="hd-elevated flex items-center justify-between rounded-lg px-3 py-2.5"
                    >
                      <span className="flex items-center gap-2 font-medium text-slate-800 dark:text-slate-100">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: item.fill }}
                        />
                        {item.name}
                      </span>
                      <span className="font-mono tabular-nums text-slate-600 dark:text-slate-300">
                        {item.value} ({pct}%)
                      </span>
                    </div>
                  );
                })}
                {kStats && (
                  <p className="pt-1 font-mono text-[11px] leading-4 text-slate-500 dark:text-slate-400">
                    {kStats.embedding_model} · {kStats.vector_dimension}-dim ·{" "}
                    {kStats.distance_metric}
                  </p>
                )}
              </div>
            </div>
          )}
        </motion.section>

        {/* System Dependency Health */}
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...CARD_TRANSITION, delay: 0.18 }}
          className="hd-surface flex flex-col rounded-xl p-5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              System Dependency Health
            </h3>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                allHealthy
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/60 dark:text-amber-300"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  allHealthy ? "bg-emerald-500" : "bg-amber-500"
                }`}
              />
              {allHealthy ? "All Ready" : "Checking"}
            </span>
          </div>

          <div className="mt-4 flex-1 space-y-2.5">
            {services.map((svc) => {
              const Icon = svc.icon;
              return (
                <div
                  key={svc.name}
                  className="hd-elevated flex items-center justify-between gap-3 rounded-lg px-3.5 py-3 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white text-slate-600 shadow-xs dark:bg-slate-900 dark:text-slate-300">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{svc.name}</p>
                      <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                        {svc.detail}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {svc.latency !== null && (
                      <span className="rounded bg-white px-2 py-0.5 font-mono text-[11px] tabular-nums text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                        {svc.latency.toFixed(1)} ms
                      </span>
                    )}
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
          <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
            Observed probe latencies only. Internal DB ports remain isolated on the Docker network.
          </p>
        </motion.section>
      </div>

      {/* Charts row 2: Agent Requests by Route + Support Ticket Status Distribution */}
      <div className="grid gap-5 lg:grid-cols-5">
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...CARD_TRANSITION, delay: 0.22 }}
          className="hd-surface rounded-xl p-5 lg:col-span-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Route className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Recorded Agent Requests by Route
              </h3>
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Aggregate count (no time series)
            </span>
          </div>

          {initialSkeleton ? (
            <div className="hd-skeleton mt-4 h-56 w-full rounded-lg" />
          ) : routeChartData.length === 0 ? (
            <div className="mt-4 flex h-56 items-center justify-center text-xs text-slate-500">
              No recorded agent runs yet. Ask a question in the AI Assistant.
            </div>
          ) : (
            <div className="mt-4 h-60 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={routeChartData}
                  layout="vertical"
                  margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    horizontal={false}
                    stroke="rgba(148,163,184,0.2)"
                  />
                  <XAxis
                    type="number"
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={130}
                    tick={{ fontSize: 11, fill: "var(--text-secondary)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(99,102,241,0.08)" }}
                    content={<ChartTooltip unit=" runs" />}
                  />
                  <Bar dataKey="count" name="Runs" radius={[0, 6, 6, 0]} barSize={18}>
                    {routeChartData.map((entry) => (
                      <Cell key={entry.route} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ ...CARD_TRANSITION, delay: 0.26 }}
          className="hd-surface rounded-xl p-5 lg:col-span-2"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Ticket className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Ticket Status Distribution
              </h3>
            </div>
            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400">
              {tickets
                ? `${tickets.count} loaded${tickets.count >= 20 ? " (max 20)" : ""}`
                : "—"}
            </span>
          </div>

          {initialSkeleton ? (
            <div className="hd-skeleton mt-4 h-56 w-full rounded-lg" />
          ) : ticketStatusData.length === 0 ? (
            <div className="mt-4 flex h-56 items-center justify-center text-xs text-slate-500">
              No support tickets loaded for this principal.
            </div>
          ) : (
            <div className="mt-4 h-60 min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={ticketStatusData} margin={{ top: 8, right: 8, left: -16, bottom: 4 }}>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke="rgba(148,163,184,0.2)"
                  />
                  <XAxis
                    dataKey="label"
                    tick={{ fontSize: 11, fill: "var(--text-secondary)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: "var(--text-muted)" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: "rgba(99,102,241,0.08)" }}
                    content={<ChartTooltip unit=" tickets" />}
                  />
                  <Bar dataKey="count" name="Tickets" radius={[6, 6, 0, 0]} barSize={32}>
                    {ticketStatusData.map((entry) => (
                      <Cell key={entry.status} fill={entry.fill} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </motion.section>
      </div>
    </div>
  );
}

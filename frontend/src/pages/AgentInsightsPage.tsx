import {
  Activity,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  GitBranch,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useCallback, useEffect, useState } from "react";

import { api, ApiError } from "../lib/api";
import { CARD_TRANSITION, MOTION_TIMINGS } from "../lib/motion";
import type { AgentRunDetail, AgentRunSummary } from "../types/api";

function getBranchFromRoute(route: string, guardrailOutcome: string): "rag" | "mcp" | "refusal" {
  if (
    guardrailOutcome !== "passed" &&
    (route === "refusal" || route === "unsupported_request" || route.includes("refusal"))
  ) {
    return "refusal";
  }
  if (route === "policy_rag") return "rag";
  if (
    route === "employee_profile" ||
    route === "leave_balance" ||
    route === "ticket_creation" ||
    route === "ticket_status" ||
    route === "ticket_list"
  ) {
    return "mcp";
  }
  return "refusal";
}

function statusPillClasses(status: string): string {
  if (status === "success" || status === "completed") {
    return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/60 dark:text-emerald-300";
  }
  if (status.includes("refusal") || status.includes("blocked")) {
    return "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/60 dark:text-rose-300";
  }
  if (status === "unsupported" || status === "clarification_required") {
    return "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/70 dark:bg-amber-950/60 dark:text-amber-300";
  }
  return "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300";
}

export function AgentInsightsPage() {
  const [runs, setRuns] = useState<AgentRunSummary[]>([]);
  const [selected, setSelected] = useState<AgentRunDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadRuns = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getAgentRuns(30);
      setRuns(res.runs);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load agent runs.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRuns();
  }, [loadRuns]);

  const inspectRun = async (runId: string) => {
    setLoadingDetail(true);
    try {
      const detail = await api.getAgentRun(runId);
      setSelected(detail);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load run details.");
    } finally {
      setLoadingDetail(false);
    }
  };

  const activeBranch = selected
    ? getBranchFromRoute(selected.selected_route, selected.guardrail_outcome)
    : null;
  const guardrailBlocked =
    selected !== null &&
    selected.guardrail_outcome !== "passed" &&
    selected.guardrail_outcome !== "redacted";

  const flowNodes = [
    {
      id: "input",
      label: "Input",
      sub: "Normalize",
      active: selected !== null,
      tone: "indigo",
    },
    {
      id: "guardrails",
      label: "Guardrails",
      sub: selected ? selected.guardrail_outcome : "Policy check",
      active: selected !== null,
      tone: guardrailBlocked ? "rose" : "emerald",
    },
    {
      id: "router",
      label: "Router",
      sub: selected ? selected.selected_route : "9 routes",
      active: selected !== null && !guardrailBlocked,
      tone: "violet",
    },
    {
      id: "branch",
      label: activeBranch === "rag" ? "Qdrant RAG" : activeBranch === "mcp" ? "MCP Tools" : activeBranch === "refusal" ? "Refusal / Fallback" : "RAG / MCP / Refusal",
      sub:
        activeBranch === "rag"
          ? "Grounded retrieval"
          : activeBranch === "mcp"
            ? `${selected?.tool_executions.length ?? 0} tool call(s)`
            : activeBranch === "refusal"
              ? "Safe boundary"
              : "Conditional branch",
      active: selected !== null,
      tone: activeBranch === "mcp" ? "cyan" : activeBranch === "refusal" ? "amber" : "indigo",
    },
    {
      id: "output",
      label: "Output Guard",
      sub: "Redaction",
      active: selected !== null,
      tone: "emerald",
    },
    {
      id: "final",
      label: "Final Answer",
      sub: selected ? `${selected.processing_ms.toFixed(0)} ms` : "Typed response",
      active: selected !== null,
      tone: "indigo",
    },
  ];

  const toneClasses: Record<string, string> = {
    indigo: "border-indigo-400 bg-indigo-50 text-indigo-800 dark:border-indigo-500/70 dark:bg-indigo-950/60 dark:text-indigo-200",
    violet: "border-violet-400 bg-violet-50 text-violet-800 dark:border-violet-500/70 dark:bg-violet-950/60 dark:text-violet-200",
    cyan: "border-cyan-400 bg-cyan-50 text-cyan-800 dark:border-cyan-500/70 dark:bg-cyan-950/60 dark:text-cyan-200",
    emerald: "border-emerald-400 bg-emerald-50 text-emerald-800 dark:border-emerald-500/70 dark:bg-emerald-950/60 dark:text-emerald-200",
    amber: "border-amber-400 bg-amber-50 text-amber-800 dark:border-amber-500/70 dark:bg-amber-950/60 dark:text-amber-200",
    rose: "border-rose-400 bg-rose-50 text-rose-800 dark:border-rose-500/70 dark:bg-rose-950/60 dark:text-rose-200",
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Agent Execution Insights
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Sanitized PostgreSQL audit logs of completed LangGraph runs. No raw sensitive queries,
            prompts, hidden model reasoning, or credentials are persisted or displayed.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadRuns()}
          disabled={loading}
          className="hd-surface inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {/* Architecture Reference vs Selected Recorded Path */}
      <section className="hd-surface rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <GitBranch className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {selected ? "Recorded Execution Path" : "Architecture Reference Flow"}
            </h3>
          </div>
          <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {selected
              ? `Inferred from saved run ${selected.run_id.slice(0, 8)}…`
              : "Static diagram · Select a run below"}
          </span>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 lg:flex-nowrap">
          {flowNodes.map((node, idx) => (
            <div key={node.id} className="flex flex-1 items-center gap-2 min-w-[130px]">
              <motion.div
                key={`${node.id}-${selected?.run_id ?? "static"}`}
                initial={selected ? { opacity: 0.45, y: 4 } : false}
                animate={{ opacity: 1, y: 0 }}
                transition={{ ...CARD_TRANSITION, delay: idx * MOTION_TIMINGS.stagger }}
                className={`w-full rounded-xl border px-3 py-2.5 transition ${
                  node.active
                    ? toneClasses[node.tone]
                    : "border-slate-200 bg-slate-50/70 text-slate-600 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400"
                }`}
              >
                <p className="text-xs font-semibold">{node.label}</p>
                <p className="mt-0.5 truncate font-mono text-[10px] opacity-80">{node.sub}</p>
              </motion.div>
              {idx < flowNodes.length - 1 && (
                <ArrowRight
                  className={`hidden h-4 w-4 shrink-0 lg:block ${
                    node.active
                      ? "text-indigo-500 dark:text-indigo-400"
                      : "text-slate-300 dark:text-slate-700"
                  }`}
                />
              )}
            </div>
          ))}
        </div>

        <p className="mt-3 text-[11px] text-slate-500 dark:text-slate-400">
          Note: The diagram above reflects saved route, guardrail outcome, and tool execution
          records — not live streaming events or internal chain-of-thought.
        </p>
      </section>

      {/* Runs table + Selected run detail */}
      <div className="grid gap-5 lg:grid-cols-3">
        <div className="hd-surface overflow-hidden rounded-xl lg:col-span-2">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-slate-800">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Activity className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              Recent Agent Runs ({runs.length})
            </div>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Click a row to inspect
            </span>
          </div>

          {loading ? (
            <div className="space-y-2 p-5">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="hd-skeleton h-9 w-full rounded-lg" />
              ))}
            </div>
          ) : runs.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              No recorded agent runs yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Route</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium">MCP Tools</th>
                    <th className="px-4 py-2.5 text-right font-medium">Observed ms</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {runs.map((r) => {
                    const active = selected?.run_id === r.run_id;
                    return (
                      <tr
                        key={r.run_id}
                        onClick={() => void inspectRun(r.run_id)}
                        className={`cursor-pointer transition ${
                          active
                            ? "bg-indigo-50/80 dark:bg-indigo-950/40"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        }`}
                      >
                        <td className="px-4 py-2.5 font-mono font-medium text-slate-900 dark:text-white">
                          {r.selected_route}
                        </td>
                        <td className="px-4 py-2.5">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${statusPillClasses(r.execution_status)}`}
                          >
                            {r.execution_status}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-cyan-700 dark:text-cyan-400">
                          {r.tool_names.length > 0 ? r.tool_names.join(", ") : "—"}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                          {r.processing_ms.toFixed(1)} ms
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Selected run detail */}
        <div className="hd-surface rounded-xl p-5">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Run Inspector</h3>
          {loadingDetail ? (
            <div className="flex items-center gap-2 py-10 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading sanitized audit record…
            </div>
          ) : (
            <AnimatePresence mode="wait">
              {!selected ? (
                <motion.p
                  key="empty"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="mt-4 text-xs leading-5 text-slate-500 dark:text-slate-400"
                >
                  Select an agent run from the table to inspect its selected route, guardrail
                  outcome, generation mode, and recorded MCP tool executions.
                </motion.p>
              ) : (
                <motion.div
                  key={selected.run_id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={CARD_TRANSITION}
                  className="mt-4 space-y-4 text-xs"
                >
                  <dl className="space-y-3">
                    <div>
                      <dt className="text-[11px] text-slate-500 dark:text-slate-400">Run ID</dt>
                      <dd className="mt-0.5 break-all font-mono text-[11px] text-slate-800 dark:text-slate-200">
                        {selected.run_id}
                      </dd>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="hd-elevated rounded-lg p-2.5">
                        <dt className="text-[10px] uppercase tracking-wide text-slate-500">Route</dt>
                        <dd className="mt-1 flex items-center gap-1 font-mono font-medium text-indigo-600 dark:text-indigo-400">
                          {selected.selected_route === "policy_rag" && (
                            <BookOpen className="h-3 w-3 shrink-0" />
                          )}
                          <span className="truncate">{selected.selected_route}</span>
                        </dd>
                      </div>
                      <div className="hd-elevated rounded-lg p-2.5">
                        <dt className="text-[10px] uppercase tracking-wide text-slate-500">
                          Guardrail
                        </dt>
                        <dd className="mt-1 flex items-center gap-1 font-mono text-slate-800 dark:text-slate-200">
                          {guardrailBlocked ? (
                            <ShieldAlert className="h-3 w-3 shrink-0 text-rose-500" />
                          ) : (
                            <ShieldCheck className="h-3 w-3 shrink-0 text-emerald-500" />
                          )}
                          <span className="truncate">{selected.guardrail_outcome}</span>
                        </dd>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div className="hd-elevated rounded-lg p-2.5">
                        <dt className="text-[10px] uppercase tracking-wide text-slate-500">Mode</dt>
                        <dd className="mt-1 font-mono text-slate-800 dark:text-slate-200">
                          {selected.generation_mode}
                        </dd>
                      </div>
                      <div className="hd-elevated rounded-lg p-2.5">
                        <dt className="text-[10px] uppercase tracking-wide text-slate-500">
                          Duration
                        </dt>
                        <dd className="mt-1 font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {selected.processing_ms.toFixed(1)} ms
                        </dd>
                      </div>
                    </div>
                  </dl>

                  <div className="border-t border-slate-100 pt-3.5 dark:border-slate-800">
                    <p className="mb-2.5 font-semibold text-slate-800 dark:text-slate-100">
                      MCP Tool Executions ({selected.tool_executions.length})
                    </p>
                    {selected.tool_executions.length === 0 ? (
                      <p className="text-slate-500 dark:text-slate-400">
                        No MCP tools were invoked for this run.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {selected.tool_executions.map((tc, idx) => (
                          <motion.li
                            key={tc.tool_call_id}
                            initial={{ opacity: 0, x: -4 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ ...CARD_TRANSITION, delay: idx * 0.05 }}
                            className="hd-elevated rounded-lg p-2.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 font-mono font-medium text-cyan-700 dark:text-cyan-300">
                                <Wrench className="h-3 w-3" />
                                {tc.tool_name}
                              </span>
                              <span className="inline-flex items-center gap-1 font-mono tabular-nums text-slate-500">
                                <Clock className="h-3 w-3" />
                                {tc.execution_ms.toFixed(1)} ms
                              </span>
                            </div>
                            <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                              <CheckCircle2 className="h-3 w-3 text-emerald-500" />
                              <span>
                                Status: <strong>{tc.execution_status}</strong>
                              </span>
                            </div>
                          </motion.li>
                        ))}
                      </ul>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </div>
      </div>
    </div>
  );
}

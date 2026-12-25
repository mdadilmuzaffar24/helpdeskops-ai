import { Activity, Clock, Loader2, RefreshCw, Wrench } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { api, ApiError } from "../lib/api";
import type { AgentRunDetail, AgentRunSummary } from "../types/api";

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
      const res = await api.getAgentRuns(25);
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

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Sanitized PostgreSQL audit logs (no raw sensitive queries, prompts, or secrets stored).
        </p>
        <button
          type="button"
          onClick={() => void loadRuns()}
          disabled={loading}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Run list */}
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-3 text-sm font-semibold text-slate-900 dark:border-slate-800 dark:text-white">
            <Activity className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            Recent Agent Runs ({runs.length})
          </div>

          {loading ? (
            <div className="flex items-center justify-center p-10 text-sm text-slate-500">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading audit records...
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Route</th>
                    <th className="px-4 py-2.5 font-medium">Status</th>
                    <th className="px-4 py-2.5 font-medium">Tools</th>
                    <th className="px-4 py-2.5 font-medium text-right">Duration</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {runs.map((r) => {
                    const active = selected?.run_id === r.run_id;
                    return (
                      <tr
                        key={r.run_id}
                        onClick={() => void inspectRun(r.run_id)}
                        className={`cursor-pointer transition ${
                          active
                            ? "bg-indigo-50/70 dark:bg-indigo-950/40"
                            : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                        }`}
                      >
                        <td className="px-4 py-2.5 font-mono font-medium text-slate-900 dark:text-white">
                          {r.selected_route}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600 dark:text-slate-300">
                          {r.execution_status}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-[11px] text-indigo-600 dark:text-indigo-400">
                          {r.tool_names.length > 0 ? r.tool_names.join(", ") : "—"}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-slate-500">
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
        <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Run Details</h3>
          {loadingDetail ? (
            <div className="flex items-center gap-2 py-8 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading run...
            </div>
          ) : !selected ? (
            <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
              Select a run on the left to inspect its route, guardrail outcome, and actual MCP tool
              executions.
            </p>
          ) : (
            <div className="mt-4 space-y-4 text-xs">
              <dl className="space-y-2">
                <div>
                  <dt className="text-slate-500">Run ID</dt>
                  <dd className="break-all font-mono text-slate-800 dark:text-slate-200">
                    {selected.run_id}
                  </dd>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <dt className="text-slate-500">Route</dt>
                    <dd className="font-mono font-medium text-indigo-600 dark:text-indigo-400">
                      {selected.selected_route}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Guardrail</dt>
                    <dd className="font-mono text-slate-800 dark:text-slate-200">
                      {selected.guardrail_outcome}
                    </dd>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <dt className="text-slate-500">Mode</dt>
                    <dd className="font-mono text-slate-800 dark:text-slate-200">
                      {selected.generation_mode}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500">Duration</dt>
                    <dd className="font-mono text-slate-800 dark:text-slate-200">
                      {selected.processing_ms.toFixed(1)} ms
                    </dd>
                  </div>
                </div>
              </dl>

              <div className="border-t border-slate-100 pt-3 dark:border-slate-800">
                <p className="mb-2 font-semibold text-slate-800 dark:text-slate-200">
                  MCP Tool Executions ({selected.tool_executions.length})
                </p>
                {selected.tool_executions.length === 0 ? (
                  <p className="text-slate-500">No MCP tools were invoked for this run.</p>
                ) : (
                  <ul className="space-y-2">
                    {selected.tool_executions.map((tc) => (
                      <li
                        key={tc.tool_call_id}
                        className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-700 dark:bg-slate-800/60"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 font-mono font-medium text-indigo-700 dark:text-indigo-300">
                            <Wrench className="h-3 w-3" />
                            {tc.tool_name}
                          </span>
                          <span className="inline-flex items-center gap-1 font-mono text-slate-500">
                            <Clock className="h-3 w-3" />
                            {tc.execution_ms.toFixed(1)} ms
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                          Status: <strong>{tc.execution_status}</strong>
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

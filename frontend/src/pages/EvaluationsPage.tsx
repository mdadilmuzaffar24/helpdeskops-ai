import { CheckCircle2, ClipboardCheck, Loader2, XCircle } from "lucide-react";
import { useEffect, useState } from "react";

import { api, ApiError } from "../lib/api";
import type { EvalReportsResponse } from "../types/api";

interface EvalCase {
  id: string;
  question: string;
  answer: string;
  category?: string;
  actual_route?: string;
  actual_status?: string;
  answer_status?: string;
  generation_mode?: string;
  cited_documents?: string[];
  tools_used?: string[];
  passed: boolean;
}

interface EvalSnapshot {
  total_cases?: number;
  passed?: number;
  overall_passed?: number;
  failed?: number;
  overall_failed?: number;
  results?: EvalCase[];
}

export function EvaluationsPage() {
  const [reports, setReports] = useState<EvalReportsResponse | null>(null);
  const [tab, setTab] = useState<"phase3" | "phase2_live" | "phase2_ext">("phase3");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api
      .getEvaluations()
      .then((res) => {
        if (active) setReports(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : "Failed to load evaluation reports.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center p-12 text-sm text-slate-500">
        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
        Loading captured evaluation snapshots...
      </div>
    );
  }

  if (error || !reports) {
    return (
      <div className="mx-auto max-w-4xl rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300">
        {error ?? "Evaluation reports unavailable."}
      </div>
    );
  }

  const activeData = (
    tab === "phase3"
      ? reports.phase3_agent
      : tab === "phase2_live"
        ? reports.phase2_live_groq
        : reports.phase2_extractive
  ) as EvalSnapshot | null;

  const total = activeData?.total_cases ?? 0;
  const passed = activeData?.passed ?? activeData?.overall_passed ?? 0;
  const failed = activeData?.failed ?? activeData?.overall_failed ?? 0;
  const cases = activeData?.results ?? [];

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
        <ClipboardCheck className="mr-1.5 inline h-4 w-4 text-indigo-600 dark:text-indigo-400" />
        These are <strong>recorded evaluation snapshots</strong> loaded from{" "}
        <code className="font-mono">docs/phase*_eval*.json</code> — not live production metrics.
      </div>

      <div className="flex flex-wrap gap-2">
        {[
          { id: "phase3", label: "Phase 3: End-to-End Agent (10 Qs)" },
          { id: "phase2_live", label: "Phase 2: RAG Live Groq (12 Qs)" },
          { id: "phase2_ext", label: "Phase 2: RAG Extractive (12 Qs)" },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
            className={`cursor-pointer rounded-lg border px-3.5 py-2 text-xs font-medium transition ${
              tab === item.id
                ? "border-indigo-600 bg-indigo-600 text-white"
                : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {!activeData ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          Report file not available.
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Total Cases</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900 dark:text-white">{total}</p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-900 dark:bg-emerald-950/30">
              <p className="text-xs text-emerald-700 dark:text-emerald-300">Passed</p>
              <p className="mt-1 text-2xl font-semibold text-emerald-800 dark:text-emerald-200">{passed}</p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
              <p className="text-xs text-slate-500">Failed</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900 dark:text-white">{failed}</p>
            </div>
          </div>

          <div className="space-y-3">
            {cases.map((c) => {
              const sources = [
                ...(c.tools_used ?? []),
                ...Array.from(new Set(c.cited_documents ?? [])),
              ];
              return (
                <div
                  key={c.id}
                  className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        <span className="mr-2 font-mono text-indigo-600 dark:text-indigo-400">
                          {c.id}
                        </span>
                        {c.question}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                        {(c.actual_route || c.category) && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono dark:bg-slate-800">
                            {c.actual_route ?? c.category}
                          </span>
                        )}
                        {c.generation_mode && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono dark:bg-slate-800">
                            {c.generation_mode}
                          </span>
                        )}
                        {sources.length > 0 && (
                          <span className="font-mono text-indigo-600 dark:text-indigo-400">
                            [{sources.join(", ")}]
                          </span>
                        )}
                      </div>
                    </div>
                    {c.passed ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        PASS
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-medium text-rose-700">
                        <XCircle className="h-3.5 w-3.5" />
                        FAIL
                      </span>
                    )}
                  </div>
                  <p className="mt-2 whitespace-pre-line rounded-lg bg-slate-50 p-3 text-xs leading-5 text-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                    {c.answer}
                  </p>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

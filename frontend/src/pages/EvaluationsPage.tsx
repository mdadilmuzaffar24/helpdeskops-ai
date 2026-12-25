import {
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  Mic,
  XCircle,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useMemo, useState } from "react";

import { AnimatedNumber } from "../components/AnimatedNumber";
import { api, ApiError } from "../lib/api";
import { CARD_TRANSITION, SPRING_NAV } from "../lib/motion";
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
  const [statusFilter, setStatusFilter] = useState<"all" | "passed" | "failed">("all");
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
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
        if (active) {
          setError(err instanceof ApiError ? err.message : "Failed to load evaluation reports.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const activeData = (
    tab === "phase3"
      ? reports?.phase3_agent
      : tab === "phase2_live"
        ? reports?.phase2_live_groq
        : reports?.phase2_extractive
  ) as EvalSnapshot | null;

  const cases = activeData?.results ?? [];
  const filteredCases = useMemo(
    () =>
      cases.filter((c) => {
        if (statusFilter === "passed") return c.passed;
        if (statusFilter === "failed") return !c.passed;
        return true;
      }),
    [cases, statusFilter],
  );

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl space-y-5">
        <div className="hd-skeleton h-12 w-full rounded-xl" />
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="hd-skeleton h-20 rounded-xl" />
          <div className="hd-skeleton h-20 rounded-xl" />
          <div className="hd-skeleton h-20 rounded-xl" />
        </div>
        <div className="hd-skeleton h-32 rounded-xl" />
        <div className="hd-skeleton h-32 rounded-xl" />
      </div>
    );
  }

  if (error || !reports) {
    return (
      <div
        role="alert"
        className="mx-auto max-w-4xl rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300"
      >
        {error ?? "Evaluation reports unavailable."}
      </div>
    );
  }

  const total = activeData?.total_cases ?? 0;
  const passed = activeData?.passed ?? activeData?.overall_passed ?? 0;
  const failed = activeData?.failed ?? activeData?.overall_failed ?? 0;

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
          Evaluation Console
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Recorded evaluation snapshots served from <code className="font-mono">docs/*.json</code>{" "}
          — distinct from live production telemetry, automated Pytest suites, and manual browser
          microphone testing.
        </p>
      </div>

      {/* Provenance banner */}
      <div className="hd-surface flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
        <div className="flex items-center gap-2">
          <ClipboardCheck className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
          <span>
            Historical recorded snapshots only. Manual browser microphone &amp; TTS checks are
            documented separately in{" "}
            <code className="font-mono text-[11px]">docs/phase4_voice_evaluation_report.md</code>.
          </span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-medium text-indigo-700 dark:border-indigo-900/70 dark:bg-indigo-950/60 dark:text-indigo-300">
          <Mic className="h-3 w-3" />
          Voice report in docs/
        </span>
      </div>

      {/* Animated tab bar + filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Evaluation snapshots"
          className="hd-surface inline-flex flex-wrap gap-1 rounded-xl p-1"
        >
          {[
            { id: "phase3", label: "Phase 3: Agent (10 Qs)" },
            { id: "phase2_live", label: "Phase 2: Live Groq (12 Qs)" },
            { id: "phase2_ext", label: "Phase 2: Extractive (12 Qs)" },
          ].map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => {
                  setTab(item.id as typeof tab);
                  setExpandedIds({});
                }}
                className={`relative cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? "text-white"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="evalTabIndicator"
                    transition={SPRING_NAV}
                    className="absolute inset-0 rounded-lg bg-indigo-600 shadow-xs"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </button>
            );
          })}
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          aria-label="Filter evaluation cases"
          className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <option value="all">All Results ({cases.length})</option>
          <option value="passed">Passed Only</option>
          <option value="failed">Failed Only</option>
        </select>
      </div>

      {!activeData ? (
        <div className="hd-surface rounded-xl p-8 text-center text-sm text-slate-500">
          Report file not available.
        </div>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="hd-surface rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Cases</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900 dark:text-white">
                <AnimatedNumber value={total} />
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 dark:border-emerald-900/70 dark:bg-emerald-950/35">
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">Passed</p>
              <p className="mt-1 text-2xl font-semibold text-emerald-800 dark:text-emerald-200">
                <AnimatedNumber value={passed} />
              </p>
            </div>
            <div className="hd-surface rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Failed</p>
              <p className="mt-1 text-2xl font-semibold text-slate-900 dark:text-white">
                <AnimatedNumber value={failed} />
              </p>
            </div>
          </div>

          {filteredCases.length === 0 ? (
            <div className="hd-surface rounded-xl p-8 text-center text-xs text-slate-500">
              No evaluation cases match the selected status filter.
            </div>
          ) : (
            <div className="space-y-3">
              {filteredCases.map((c) => {
                const sources = [
                  ...(c.tools_used ?? []),
                  ...Array.from(new Set(c.cited_documents ?? [])),
                ];
                const isLong = c.answer.length > 260;
                const expanded = Boolean(expandedIds[c.id]) || !isLong;
                return (
                  <motion.div
                    key={c.id}
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={CARD_TRANSITION}
                    className="hd-surface rounded-xl p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          <span className="mr-2 font-mono text-indigo-600 dark:text-indigo-400">
                            {c.id}
                          </span>
                          {c.question}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                          {(c.actual_route || c.category) && (
                            <span className="hd-elevated rounded px-1.5 py-0.5 font-mono">
                              {c.actual_route ?? c.category}
                            </span>
                          )}
                          {c.generation_mode && (
                            <span className="hd-elevated rounded px-1.5 py-0.5 font-mono">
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
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 dark:border-emerald-900/70 dark:bg-emerald-950/60 dark:text-emerald-300">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          PASS
                        </span>
                      ) : (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-medium text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/60 dark:text-rose-300">
                          <XCircle className="h-3.5 w-3.5" />
                          FAIL
                        </span>
                      )}
                    </div>

                    <div className="hd-elevated mt-3 rounded-lg p-3">
                      <AnimatePresence initial={false}>
                        <motion.p
                          key={`${c.id}-${expanded}`}
                          initial={{ opacity: 0.7 }}
                          animate={{ opacity: 1 }}
                          className="whitespace-pre-line text-xs leading-5 text-slate-700 dark:text-slate-200"
                        >
                          {expanded ? c.answer : `${c.answer.slice(0, 260)}…`}
                        </motion.p>
                      </AnimatePresence>
                      {isLong && (
                        <button
                          type="button"
                          onClick={() => toggleExpand(c.id)}
                          className="mt-2 inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
                        >
                          <ChevronDown
                            className={`h-3.5 w-3.5 transition-transform ${
                              expanded ? "rotate-180" : ""
                            }`}
                          />
                          {expanded ? "Show less" : "Show full captured answer"}
                        </button>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

import { CheckCircle2, Clock, ShieldAlert, Wrench } from "lucide-react";
import { motion } from "motion/react";

import { EASE_OUT_EXPO } from "../lib/motion";
import type { TraceStep } from "../types/api";

interface TraceTimelineProps {
  trace: TraceStep[];
}

function statusStyle(status: string): string {
  if (status === "blocked" || status === "denied" || status === "error") {
    return "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/80 dark:bg-rose-950/60 dark:text-rose-300";
  }
  if (status === "redacted") {
    return "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/80 dark:bg-amber-950/60 dark:text-amber-300";
  }
  return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/80 dark:bg-emerald-950/60 dark:text-emerald-300";
}

export function TraceTimeline({ trace }: TraceTimelineProps) {
  if (trace.length === 0) {
    return (
      <p className="text-xs text-slate-500 dark:text-slate-400">
        No execution trace events recorded for this run.
      </p>
    );
  }

  return (
    <div className="space-y-1.5">
      <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase dark:text-slate-500">
        Recorded execution trace ({trace.length} executed nodes)
      </p>
      <ol className="space-y-1.5">
        {trace.map((step, idx) => {
          const isBlocked =
            step.status === "blocked" || step.status === "denied" || step.status === "error";
          return (
            <motion.li
              key={`${step.order}-${step.node}`}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.18, delay: Math.min(idx * 0.04, 0.32), ease: EASE_OUT_EXPO }}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs"
            >
              <div className="flex items-center gap-2.5">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[var(--bg-elevated)] font-mono text-[10px] font-semibold text-slate-600 tabular-nums dark:text-slate-300">
                  {step.order}
                </span>
                {isBlocked ? (
                  <ShieldAlert className="h-3.5 w-3.5 text-rose-500" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                )}
                <span className="font-mono font-medium text-slate-800 dark:text-slate-100">
                  {step.node}
                </span>
                {step.tool_name && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-indigo-50 px-1.5 py-0.5 font-mono text-[11px] text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                    <Wrench className="h-3 w-3" />
                    {step.tool_name}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`rounded-md border px-2 py-0.5 text-[10px] font-medium ${statusStyle(step.status)}`}
                >
                  {step.status}
                </span>
                <span className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                  <Clock className="h-3 w-3" />
                  {step.duration_ms.toFixed(1)} ms
                </span>
              </div>
            </motion.li>
          );
        })}
      </ol>
    </div>
  );
}

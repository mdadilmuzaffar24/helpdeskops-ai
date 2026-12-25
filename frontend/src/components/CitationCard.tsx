import { ChevronDown, FileText } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

import { EASE_OUT_EXPO } from "../lib/motion";
import type { CitationItem } from "../types/api";

interface CitationCardProps {
  citation: CitationItem;
}

export function CitationCard({ citation }: CitationCardProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-xs transition-colors hover:border-indigo-300/70 dark:hover:border-indigo-700/70">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          <span className="shrink-0 rounded-md bg-indigo-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
            {citation.citation_id}
          </span>
          <div className="min-w-0">
            <p className="break-words font-semibold text-slate-900 dark:text-white">
              {citation.title}
            </p>
            <p className="break-words text-[11px] text-slate-500 dark:text-slate-400">
              <span className="font-mono">{citation.document_id}</span> · v{citation.version} ·{" "}
              {citation.section_heading}
            </p>
          </div>
        </div>
        <span
          title="Raw cosine retrieval similarity (not answer accuracy or confidence percentage)"
          className="shrink-0 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-slate-600 tabular-nums dark:text-slate-300"
        >
          sim {citation.similarity_score.toFixed(3)}
        </span>
      </div>

      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        className="mt-2 inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-indigo-600 transition hover:text-indigo-700 focus:outline-none focus-visible:underline dark:text-indigo-400"
      >
        <FileText className="h-3 w-3" />
        {expanded ? "Hide supporting excerpt" : "View supporting excerpt"}
        <ChevronDown
          className={`h-3 w-3 transition-transform duration-200 ${expanded ? "rotate-180" : ""}`}
        />
      </button>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
            className="overflow-hidden"
          >
            <p className="mt-2 break-words rounded-md border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 leading-relaxed text-slate-600 dark:text-slate-300">
              {citation.excerpt}
            </p>
            <p className="mt-1.5 text-[10px] text-slate-400 dark:text-slate-500">
              Retrieval similarity score ({citation.similarity_score.toFixed(3)}) measures vector
              proximity — not answer accuracy or calibrated confidence.
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

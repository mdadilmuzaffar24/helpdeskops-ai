import { ChevronDown, ChevronUp, FileText } from "lucide-react";
import { useState } from "react";

import type { CitationItem } from "../types/api";

interface CitationCardProps {
  citation: CitationItem;
}

export function CitationCard({ citation }: CitationCardProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-xs dark:border-slate-700 dark:bg-slate-800/60">
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2">
          <span className="shrink-0 rounded bg-indigo-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300">
            {citation.citation_id}
          </span>
          <div className="min-w-0">
            <p className="truncate font-semibold text-slate-800 dark:text-slate-100">
              {citation.title}
            </p>
            <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
              {citation.source_reference}
            </p>
          </div>
        </div>
        <span className="shrink-0 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[11px] text-slate-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300">
          cos {citation.similarity_score.toFixed(3)}
        </span>
      </div>

      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="mt-2 inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-700 dark:text-indigo-400"
      >
        <FileText className="h-3 w-3" />
        {expanded ? "Hide excerpt" : "View supporting excerpt"}
        {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
      </button>

      {expanded && (
        <p className="mt-2 rounded border border-slate-200 bg-white p-2.5 leading-relaxed text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
          {citation.excerpt}
        </p>
      )}
    </div>
  );
}

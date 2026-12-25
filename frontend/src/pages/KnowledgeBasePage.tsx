import { BookOpen, FileText, Loader2, Search, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type FormEvent, useCallback, useEffect, useState } from "react";

import { AnimatedNumber } from "../components/AnimatedNumber";
import { api, ApiError } from "../lib/api";
import { CARD_TRANSITION } from "../lib/motion";
import type { KnowledgeDocument, KnowledgeStatsResponse, SearchHit } from "../types/api";

export function KnowledgeBasePage() {
  const [stats, setStats] = useState<KnowledgeStatsResponse | null>(null);
  const [docs, setDocs] = useState<KnowledgeDocument[]>([]);
  const [department, setDepartment] = useState<string>("");
  const [query, setQuery] = useState("");
  const [searchResults, setSearchResults] = useState<SearchHit[] | null>(null);
  const [selectedDoc, setSelectedDoc] = useState<KnowledgeDocument | null>(null);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadDocs = useCallback(async () => {
    setLoadingDocs(true);
    setError(null);
    try {
      const [st, dl] = await Promise.all([
        api.getKnowledgeStats(),
        api.getKnowledgeDocuments({ department: department || undefined, limit: 100 }),
      ]);
      setStats(st);
      setDocs(dl.documents);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load policy documents.");
    } finally {
      setLoadingDocs(false);
    }
  }, [department]);

  useEffect(() => {
    void loadDocs();
  }, [loadDocs]);

  const handleSearch = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchResults(null);
      return;
    }
    setSearching(true);
    setError(null);
    try {
      const res = await api.searchKnowledge({
        query: trimmed,
        department: department || undefined,
        top_k: 6,
      });
      setSearchResults(res.results);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Policy search failed.");
    } finally {
      setSearching(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
          Policy Knowledge Base
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Fictional HR and IT demonstration policies indexed in Qdrant with{" "}
          {stats ? `${stats.embedding_model} (${stats.vector_dimension}-dim)` : "semantic vectors"}.
          Ingestion is CLI-only (read-only UI).
        </p>
      </div>

      {/* Stats strip */}
      <div className="grid gap-4 sm:grid-cols-4">
        {[
          { label: "Total Documents", value: stats?.total_documents },
          { label: "HR Documents", value: stats?.hr_documents },
          { label: "IT Documents", value: stats?.it_documents },
          { label: "Indexed Chunks", value: stats?.total_chunks },
        ].map((item) => (
          <div key={item.label} className="hd-surface rounded-xl p-4">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{item.label}</p>
            {loadingDocs && !stats ? (
              <div className="hd-skeleton mt-2 h-7 w-12 rounded" />
            ) : (
              <p className="mt-1.5 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
                {item.value !== undefined ? <AnimatedNumber value={item.value} /> : "—"}
              </p>
            )}
          </div>
        ))}
      </div>

      {/* Search & filter bar */}
      <form
        onSubmit={(e) => void handleSearch(e)}
        className="hd-surface flex flex-wrap items-center gap-2.5 rounded-xl p-3.5"
      >
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Semantic search across indexed HR & IT policies..."
            aria-label="Semantic policy search"
            className="h-9 w-full rounded-lg border border-slate-200 bg-white pr-3 pl-9 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>
        <select
          value={department}
          onChange={(e) => {
            setDepartment(e.target.value);
            setSearchResults(null);
          }}
          aria-label="Filter by department"
          className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
        >
          <option value="">All Departments</option>
          <option value="HR">HR</option>
          <option value="IT">IT</option>
        </select>
        <button
          type="submit"
          disabled={searching}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-xs font-medium text-white shadow-sm transition hover:bg-indigo-700 disabled:opacity-50"
        >
          {searching && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Search
        </button>
        {searchResults && (
          <button
            type="button"
            onClick={() => {
              setQuery("");
              setSearchResults(null);
            }}
            className="h-9 cursor-pointer rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Clear
          </button>
        )}
      </form>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {/* Search results */}
      <AnimatePresence>
        {searchResults && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={CARD_TRANSITION}
            className="space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Semantic Search Results ({searchResults.length})
              </h3>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                Scores indicate cosine retrieval similarity, not answer accuracy.
              </span>
            </div>
            {searchResults.length === 0 ? (
              <div className="hd-surface rounded-xl p-6 text-center text-xs text-slate-500">
                No policy chunks met the minimum cosine similarity threshold for this query.
              </div>
            ) : (
              <div className="grid gap-3">
                {searchResults.map((hit) => (
                  <div key={hit.chunk_id} className="hd-surface rounded-xl p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-slate-900 dark:text-white">
                          {hit.title} — {hit.section_heading}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                          {hit.source_reference} · {hit.department} · {hit.category}
                        </p>
                      </div>
                      <span
                        title="Cosine retrieval similarity (not answer accuracy or confidence)"
                        className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] tabular-nums text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        sim {hit.similarity_score.toFixed(3)}
                      </span>
                    </div>
                    <p className="mt-2.5 whitespace-pre-line text-xs leading-5 text-slate-600 dark:text-slate-300">
                      {hit.content}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Expandable selected document metadata panel */}
      <AnimatePresence>
        {selectedDoc && (
          <motion.div
            key={selectedDoc.document_id}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={CARD_TRANSITION}
            className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-5 text-xs dark:border-indigo-900/70 dark:bg-indigo-950/35"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                <FileText className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                {selectedDoc.title} ({selectedDoc.document_id})
              </div>
              <button
                type="button"
                onClick={() => setSelectedDoc(null)}
                aria-label="Close document details"
                className="cursor-pointer rounded p-1 text-slate-400 hover:bg-white/60 hover:text-slate-700 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <dl className="mt-3 grid gap-3 sm:grid-cols-3">
              <div>
                <dt className="text-[11px] text-slate-500 dark:text-slate-400">Source File</dt>
                <dd className="mt-0.5 font-mono text-slate-800 dark:text-slate-200">
                  {selectedDoc.source_filename}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-500 dark:text-slate-400">Owner</dt>
                <dd className="mt-0.5 text-slate-800 dark:text-slate-200">{selectedDoc.owner}</dd>
              </div>
              <div>
                <dt className="text-[11px] text-slate-500 dark:text-slate-400">Embedding Model</dt>
                <dd className="mt-0.5 font-mono text-slate-800 dark:text-slate-200">
                  {selectedDoc.embedding_model}
                </dd>
              </div>
            </dl>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Document table */}
      <div className="hd-surface overflow-hidden rounded-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <BookOpen className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            Indexed Policy Documents ({docs.length})
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Click a row to view metadata
          </span>
        </div>

        {loadingDocs ? (
          <div className="space-y-2 p-5">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="hd-skeleton h-9 w-full rounded-lg" />
            ))}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">ID</th>
                  <th className="px-4 py-3 font-medium">Title</th>
                  <th className="px-4 py-3 font-medium">Department</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">Version</th>
                  <th className="px-4 py-3 font-medium">Effective</th>
                  <th className="px-4 py-3 text-right font-medium">Chunks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {docs.map((doc) => {
                  const isActive = selectedDoc?.document_id === doc.document_id;
                  return (
                    <tr
                      key={doc.document_id}
                      onClick={() => setSelectedDoc(isActive ? null : doc)}
                      className={`cursor-pointer transition ${
                        isActive
                          ? "bg-indigo-50/70 dark:bg-indigo-950/35"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      }`}
                    >
                      <td className="px-4 py-3 font-mono font-medium text-indigo-600 dark:text-indigo-400">
                        {doc.document_id}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                        {doc.title}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            doc.department === "HR"
                              ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300"
                              : "bg-cyan-50 text-cyan-700 dark:bg-cyan-950/70 dark:text-cyan-300"
                          }`}
                        >
                          {doc.department}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {doc.category}
                      </td>
                      <td className="px-4 py-3 font-mono text-slate-500">v{doc.version}</td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-500">
                        {doc.effective_date}
                      </td>
                      <td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-200">
                        {doc.chunk_count}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

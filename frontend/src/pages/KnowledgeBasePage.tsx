import { BookOpen, FileText, Loader2, Search } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useState } from "react";

import { api, ApiError } from "../lib/api";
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
      {/* Stats strip */}
      <div className="grid gap-4 sm:grid-cols-4">
        {[
          { label: "Total Documents", value: stats?.total_documents ?? "—" },
          { label: "HR Documents", value: stats?.hr_documents ?? "—" },
          { label: "IT Documents", value: stats?.it_documents ?? "—" },
          { label: "Indexed Chunks", value: stats?.total_chunks ?? "—" },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{item.label}</p>
            <p className="mt-1 text-xl font-semibold text-slate-900 dark:text-white">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      {/* Search & filter bar */}
      <form
        onSubmit={(e) => void handleSearch(e)}
        className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
      >
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Semantic search across indexed HR & IT policies..."
            className="h-9 w-full rounded-lg border border-slate-300 bg-white pr-3 pl-9 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
          />
        </div>
        <select
          value={department}
          onChange={(e) => {
            setDepartment(e.target.value);
            setSearchResults(null);
          }}
          aria-label="Filter by department"
          className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
        >
          <option value="">All Departments</option>
          <option value="HR">HR</option>
          <option value="IT">IT</option>
        </select>
        <button
          type="submit"
          disabled={searching}
          className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-4 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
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
            className="h-9 cursor-pointer rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
          >
            Clear
          </button>
        )}
      </form>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Search results */}
      {searchResults && (
        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Semantic Search Results ({searchResults.length})
          </h3>
          {searchResults.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
              No policy chunks met the minimum cosine similarity threshold for this query.
            </div>
          ) : (
            <div className="grid gap-3">
              {searchResults.map((hit) => (
                <div
                  key={hit.chunk_id}
                  className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-slate-900 dark:text-white">
                        {hit.title} — {hit.section_heading}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {hit.source_reference} · {hit.department} · {hit.category}
                      </p>
                    </div>
                    <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      cos {hit.similarity_score.toFixed(3)}
                    </span>
                  </div>
                  <p className="mt-2 whitespace-pre-line text-xs leading-5 text-slate-600 dark:text-slate-300">
                    {hit.content}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Document table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <BookOpen className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            Indexed Policy Documents ({docs.length})
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Ingestion is CLI-only (read-only UI)
          </span>
        </div>

        {loadingDocs ? (
          <div className="flex items-center justify-center p-10 text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading documents from Qdrant...
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">ID</th>
                  <th className="px-4 py-3 font-medium">Title</th>
                  <th className="px-4 py-3 font-medium">Department</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">Version</th>
                  <th className="px-4 py-3 font-medium">Effective</th>
                  <th className="px-4 py-3 font-medium text-right">Chunks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {docs.map((doc) => (
                  <tr
                    key={doc.document_id}
                    onClick={() => setSelectedDoc(selectedDoc?.document_id === doc.document_id ? null : doc)}
                    className="cursor-pointer transition hover:bg-slate-50 dark:hover:bg-slate-800/40"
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
                            ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                            : "bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300"
                        }`}
                      >
                        {doc.department}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{doc.category}</td>
                    <td className="px-4 py-3 font-mono text-slate-500">v{doc.version}</td>
                    <td className="px-4 py-3 font-mono text-slate-500">{doc.effective_date}</td>
                    <td className="px-4 py-3 text-right font-mono text-slate-700 dark:text-slate-200">
                      {doc.chunk_count}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedDoc && (
        <div className="rounded-xl border border-indigo-200 bg-indigo-50/40 p-5 text-xs dark:border-indigo-900 dark:bg-indigo-950/30">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <FileText className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            {selectedDoc.title} ({selectedDoc.document_id})
          </div>
          <dl className="mt-3 grid gap-2 sm:grid-cols-3">
            <div>
              <dt className="text-slate-500">Source File</dt>
              <dd className="font-mono text-slate-800 dark:text-slate-200">{selectedDoc.source_filename}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Owner</dt>
              <dd className="text-slate-800 dark:text-slate-200">{selectedDoc.owner}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Embedding Model</dt>
              <dd className="font-mono text-slate-800 dark:text-slate-200">{selectedDoc.embedding_model}</dd>
            </div>
          </dl>
        </div>
      )}
    </div>
  );
}

import { Loader2, Plus, RefreshCw, Ticket, X } from "lucide-react";
import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";

import { api, ApiError } from "../lib/api";
import type { SupportTicket } from "../types/api";

function priorityBadge(prio: string): string {
  if (prio === "P1") return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-900";
  if (prio === "P2") return "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900";
  return "bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
}

function statusBadge(status: string): string {
  if (status === "open") return "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-900";
  if (status === "in_progress") return "bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-900";
  if (status === "resolved" || status === "closed") return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900";
  return "bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
}

interface SupportTicketsPageProps {
  refreshToken?: number;
}

export function SupportTicketsPage({ refreshToken }: SupportTicketsPageProps) {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [principal, setPrincipal] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [selected, setSelected] = useState<SupportTicket | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create ticket modal state (routed through validated Agent workflow!)
  const [createOpen, setCreateOpen] = useState(false);
  const [createDesc, setCreateDesc] = useState("");
  const [createCategory, setCreateCategory] = useState("VPN");
  const [createPriority, setCreatePriority] = useState("P3");
  const [submitting, setSubmitting] = useState(false);
  const [createFeedback, setCreateFeedback] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getTickets(20);
      setTickets(res.tickets);
      setPrincipal(res.authorized_employee_id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load tickets.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets, refreshToken]);

  const filtered = useMemo(
    () =>
      tickets.filter((t) => {
        if (statusFilter && t.status !== statusFilter) return false;
        if (priorityFilter && t.priority !== priorityFilter) return false;
        return true;
      }),
    [tickets, statusFilter, priorityFilter],
  );

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!createDesc.trim()) return;
    setSubmitting(true);
    setCreateFeedback(null);
    try {
      const prompt = `Create a ${createPriority} ${createCategory} support ticket because ${createDesc.trim()}`;
      const res = await api.agentChat({
        question: prompt,
        client_request_id: crypto.randomUUID(),
      });
      if (res.status === "success" && res.selected_route === "ticket_creation") {
        setCreateOpen(false);
        setCreateDesc("");
        await loadTickets();
      } else {
        setCreateFeedback(res.answer);
      }
    } catch (err) {
      setCreateFeedback(err instanceof ApiError ? err.message : "Ticket creation failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="">All Statuses</option>
            <option value="open">Open</option>
            <option value="in_progress">In Progress</option>
            <option value="waiting_on_requester">Waiting</option>
            <option value="resolved">Resolved</option>
            <option value="closed">Closed</option>
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            aria-label="Filter by priority"
            className="h-9 rounded-lg border border-slate-300 bg-white px-3 text-xs dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          >
            <option value="">All Priorities</option>
            <option value="P1">P1</option>
            <option value="P2">P2</option>
            <option value="P3">P3</option>
            <option value="P4">P4</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadTickets()}
            disabled={loading}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setCreateFeedback(null);
              setCreateOpen(true);
            }}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 text-xs font-medium text-white hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            New Ticket
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Tickets table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Ticket className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            My Tickets {principal ? `(${principal})` : ""} — {filtered.length}
          </div>
          <span className="text-[11px] text-slate-500">Read &amp; create via MCP (no editing API)</span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center p-10 text-sm text-slate-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            Loading tickets from PostgreSQL via MCP...
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No tickets match the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-500 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Ticket ID</th>
                  <th className="px-4 py-3 font-medium">Subject</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">Priority</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((t) => (
                  <tr
                    key={t.ticket_id}
                    onClick={() => setSelected(selected?.ticket_id === t.ticket_id ? null : t)}
                    className="cursor-pointer transition hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-3 font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                      {t.ticket_id}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                      {t.subject}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{t.category}</td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium ${priorityBadge(t.priority)}`}>
                        {t.priority}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${statusBadge(t.status)}`}>
                        {t.status.replace("_", " ")}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-500">
                      {t.created_at.slice(0, 19).replace("T", " ")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Selected detail card */}
      {selected && (
        <div className="rounded-xl border border-indigo-200 bg-white p-5 dark:border-indigo-900 dark:bg-slate-900">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                {selected.ticket_id}
              </p>
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                {selected.subject}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="text-slate-400 hover:text-slate-600"
              aria-label="Close detail"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="mt-3 text-sm leading-6 text-slate-700 dark:text-slate-200">
            {selected.description}
          </p>
          <p className="mt-3 text-[11px] text-slate-500">
            Category: {selected.category} · Priority: {selected.priority} · Status: {selected.status} · Updated: {selected.updated_at}
          </p>
        </div>
      )}

      {/* Create ticket modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]">
          <form
            onSubmit={(e) => void handleCreate(e)}
            className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-slate-900 dark:text-white">
                Create Support Ticket
              </h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close dialog"
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Submitted through the validated LangGraph agent workflow with automatic PII redaction
              before PostgreSQL storage.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-3">
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Category
                <select
                  value={createCategory}
                  onChange={(e) => setCreateCategory(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {["VPN", "Software", "Hardware", "Access", "Security", "IT", "HR"].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                Priority
                <select
                  value={createPriority}
                  onChange={(e) => setCreatePriority(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {["P1", "P2", "P3", "P4"].map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </label>
            </div>

            <label className="mt-3 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Issue Description
              <textarea
                rows={4}
                required
                minLength={8}
                maxLength={800}
                value={createDesc}
                onChange={(e) => setCreateDesc(e.target.value)}
                placeholder="Describe the HR or IT issue clearly (avoid real personal info)..."
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </label>

            {createFeedback && (
              <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                {createFeedback}
              </p>
            )}

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="cursor-pointer rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || !createDesc.trim()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                Submit Ticket
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

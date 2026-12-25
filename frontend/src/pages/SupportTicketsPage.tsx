import { CheckCircle2, Loader2, Plus, RefreshCw, Ticket, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";

import { api, ApiError } from "../lib/api";
import { MODAL_TRANSITION } from "../lib/motion";
import type { SupportTicket } from "../types/api";

function priorityBadge(prio: string): string {
  if (prio === "P1")
    return "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-900/80";
  if (prio === "P2")
    return "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-900/80";
  return "bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700";
}

function statusBadge(status: string): string {
  if (status === "open")
    return "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/60 dark:text-indigo-300 dark:border-indigo-900/80";
  if (status === "in_progress")
    return "bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-950/60 dark:text-cyan-300 dark:border-cyan-900/80";
  if (status === "resolved" || status === "closed")
    return "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-900/80";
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

  // Create ticket modal state (routed through validated Agent workflow)
  const [createOpen, setCreateOpen] = useState(false);
  const [createDesc, setCreateDesc] = useState("");
  const [createCategory, setCreateCategory] = useState("VPN");
  const [createPriority, setCreatePriority] = useState("P3");
  const [submitting, setSubmitting] = useState(false);
  const [createFeedback, setCreateFeedback] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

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

  // Close drawer or modal on Escape
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (createOpen && !submitting) setCreateOpen(false);
        else if (selected) setSelected(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [createOpen, submitting, selected]);

  // Auto-dismiss success toast
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(t);
  }, [toast]);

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
    if (!createDesc.trim() || submitting) return;
    setSubmitting(true);
    setCreateFeedback(null);
    try {
      const prompt = `Create a ${createPriority} ${createCategory} support ticket because ${createDesc.trim()}`;
      const res = await api.agentChat({
        question: prompt,
        client_request_id: crypto.randomUUID(),
      });
      if (res.status === "success" && res.selected_route === "ticket_creation") {
        const createdId =
          res.tool_result_summary && typeof res.tool_result_summary.ticket_id === "string"
            ? res.tool_result_summary.ticket_id
            : null;
        setCreateOpen(false);
        setCreateDesc("");
        setToast(createdId ? `Ticket ${createdId} created via MCP.` : "Support ticket created.");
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
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Support Tickets
          </h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Authorized tickets retrieved via PostgreSQL MCP. Filters apply only to loaded tickets
            ({tickets.length}); editing and deletion are not exposed by the API.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadTickets()}
            disabled={loading}
            className="hd-surface inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-xs font-medium text-slate-700 transition hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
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
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 text-xs font-medium text-white shadow-sm transition hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            New Ticket
          </button>
        </div>
      </div>

      {/* Success toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={MODAL_TRANSITION}
            role="status"
            className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-900/70 dark:bg-emerald-950/50 dark:text-emerald-200"
          >
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
              {toast}
            </span>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="cursor-pointer opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Filter toolbar */}
      <div className="hd-surface flex flex-wrap items-center gap-2.5 rounded-xl p-3">
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
          className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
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
          className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-800 focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        >
          <option value="">All Priorities</option>
          <option value="P1">P1</option>
          <option value="P2">P2</option>
          <option value="P3">P3</option>
          <option value="P4">P4</option>
        </select>

        {(statusFilter || priorityFilter) && (
          <button
            type="button"
            onClick={() => {
              setStatusFilter("");
              setPriorityFilter("");
            }}
            className="h-9 cursor-pointer rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            Clear filters
          </button>
        )}

        <span className="ml-auto text-[11px] font-medium text-slate-500 dark:text-slate-400">
          Showing {filtered.length} of {tickets.length}
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700 dark:border-rose-900/70 dark:bg-rose-950/50 dark:text-rose-300"
        >
          {error}
        </div>
      )}

      {/* Tickets table */}
      <div className="hd-surface overflow-hidden rounded-xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
            <Ticket className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
            My Tickets {principal ? `(${principal})` : ""}
          </div>
          <span className="text-[11px] text-slate-500 dark:text-slate-400">
            Click a ticket to inspect details
          </span>
        </div>

        {loading ? (
          <div className="space-y-2 p-5">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="hd-skeleton h-10 w-full rounded-lg" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No tickets match the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-500 dark:border-slate-800 dark:bg-slate-800/40 dark:text-slate-400">
                <tr>
                  <th className="px-4 py-3 font-medium">Ticket ID</th>
                  <th className="px-4 py-3 font-medium">Subject</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">Priority</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Created</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filtered.map((t) => {
                  const isActive = selected?.ticket_id === t.ticket_id;
                  return (
                    <tr
                      key={t.ticket_id}
                      onClick={() => setSelected(isActive ? null : t)}
                      className={`cursor-pointer transition ${
                        isActive
                          ? "bg-indigo-50/70 dark:bg-indigo-950/35"
                          : "hover:bg-slate-50 dark:hover:bg-slate-800/40"
                      }`}
                    >
                      <td className="px-4 py-3 font-mono font-semibold text-indigo-600 dark:text-indigo-400">
                        {t.ticket_id}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">
                        {t.subject}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        {t.category}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full border px-2 py-0.5 font-mono text-[11px] font-medium ${priorityBadge(t.priority)}`}
                        >
                          {t.priority}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${statusBadge(t.status)}`}
                        >
                          {t.status.replace(/_/g, " ")}
                        </span>
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {t.created_at.slice(0, 19).replace("T", " ")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Slide-over detail drawer */}
      <AnimatePresence>
        {selected && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setSelected(null)}
              className="fixed inset-0 z-40 bg-slate-950/35 backdrop-blur-[1px]"
              aria-hidden="true"
            />
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={MODAL_TRANSITION}
              role="dialog"
              aria-label={`Ticket ${selected.ticket_id} details`}
              className="hd-surface fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col border-l p-6 shadow-2xl"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                <div>
                  <p className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400">
                    {selected.ticket_id}
                  </p>
                  <h3 className="mt-1 text-base font-semibold text-slate-900 dark:text-white">
                    {selected.subject}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  aria-label="Close ticket details"
                  className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium ${priorityBadge(selected.priority)}`}
                >
                  {selected.priority}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium capitalize ${statusBadge(selected.status)}`}
                >
                  {selected.status.replace(/_/g, " ")}
                </span>
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {selected.category}
                </span>
              </div>

              <div className="mt-5 flex-1 space-y-4 overflow-y-auto text-xs">
                <div>
                  <p className="font-semibold text-slate-500 uppercase tracking-wide text-[10px]">
                    Description (Sanitized)
                  </p>
                  <p className="hd-elevated mt-2 whitespace-pre-line rounded-lg p-3.5 text-sm leading-6 text-slate-700 dark:text-slate-200">
                    {selected.description}
                  </p>
                </div>

                <dl className="grid grid-cols-2 gap-3">
                  <div className="hd-elevated rounded-lg p-3">
                    <dt className="text-[10px] uppercase tracking-wide text-slate-500">Created</dt>
                    <dd className="mt-1 font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {selected.created_at.slice(0, 19).replace("T", " ")}
                    </dd>
                  </div>
                  <div className="hd-elevated rounded-lg p-3">
                    <dt className="text-[10px] uppercase tracking-wide text-slate-500">Updated</dt>
                    <dd className="mt-1 font-mono tabular-nums text-slate-800 dark:text-slate-200">
                      {selected.updated_at.slice(0, 19).replace("T", " ")}
                    </dd>
                  </div>
                </dl>
              </div>
              <p className="mt-4 border-t border-slate-100 pt-3 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
                Read-only view. Ticket updates and deletions are not implemented in this version.
              </p>
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Create ticket modal */}
      <AnimatePresence>
        {createOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => {
              if (!submitting) setCreateOpen(false);
            }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-[2px]"
          >
            <motion.form
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 6 }}
              transition={MODAL_TRANSITION}
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => void handleCreate(e)}
              role="dialog"
              aria-modal="true"
              aria-labelledby="create-ticket-title"
              className="hd-surface w-full max-w-md rounded-2xl p-6 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <h3
                  id="create-ticket-title"
                  className="text-base font-semibold text-slate-900 dark:text-white"
                >
                  Create Support Ticket
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    if (!submitting) setCreateOpen(false);
                  }}
                  aria-label="Close dialog"
                  className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                Submitted through the validated LangGraph agent workflow with automatic PII
                redaction before PostgreSQL storage.
              </p>

              <div className="mt-4 grid grid-cols-2 gap-3">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Category
                  <select
                    value={createCategory}
                    onChange={(e) => setCreateCategory(e.target.value)}
                    disabled={submitting}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {["VPN", "Software", "Hardware", "Access", "Security", "IT", "HR"].map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Priority
                  <select
                    value={createPriority}
                    onChange={(e) => setCreatePriority(e.target.value)}
                    disabled={submitting}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  >
                    {["P1", "P2", "P3", "P4"].map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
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
                  disabled={submitting}
                  value={createDesc}
                  onChange={(e) => setCreateDesc(e.target.value)}
                  placeholder="Describe the HR or IT issue clearly (avoid real personal info)..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white p-2.5 text-sm focus:border-indigo-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </label>

              {createFeedback && (
                <p
                  role="alert"
                  className="mt-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200"
                >
                  {createFeedback}
                </p>
              )}

              <div className="mt-5 flex justify-end gap-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setCreateOpen(false)}
                  className="cursor-pointer rounded-lg border border-slate-200 px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || !createDesc.trim()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
                >
                  {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Submit Ticket
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

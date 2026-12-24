import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Database,
  RefreshCw,
  Server,
  XCircle,
} from "lucide-react";

import type { ConnectivitySnapshot, DependencyStatus } from "../lib/api";

interface SystemStatusPanelProps {
  snapshot: ConnectivitySnapshot | null;
  loading: boolean;
  onRefresh: () => void;
}

type VisualState = "checking" | "ok" | "error";

function StatusBadge({ state, label }: { state: VisualState; label: string }) {
  const styles: Record<VisualState, string> = {
    checking: "border-slate-200 bg-slate-100 text-slate-600",
    ok: "border-emerald-200 bg-emerald-50 text-emerald-700",
    error: "border-rose-200 bg-rose-50 text-rose-700",
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${styles[state]}`}
    >
      {state === "checking" && <RefreshCw className="h-3 w-3 animate-spin" aria-hidden="true" />}
      {state === "ok" && <CheckCircle2 className="h-3 w-3" aria-hidden="true" />}
      {state === "error" && <XCircle className="h-3 w-3" aria-hidden="true" />}
      {label}
    </span>
  );
}

function DependencyCard({
  title,
  endpointLabel,
  icon: Icon,
  state,
  statusLabel,
  latencyMs,
  detail,
}: {
  title: string;
  endpointLabel: string;
  icon: typeof Server;
  state: VisualState;
  statusLabel: string;
  latencyMs: number | null;
  detail: string;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
            <Icon className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
            <p className="font-mono text-xs text-slate-500">{endpointLabel}</p>
          </div>
        </div>
        <StatusBadge state={state} label={statusLabel} />
      </div>

      <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs">
        <span className="truncate text-slate-600" title={detail}>
          {detail}
        </span>
        {latencyMs !== null && (
          <span className="ml-3 shrink-0 font-mono text-slate-500">{latencyMs.toFixed(2)} ms</span>
        )}
      </div>
    </div>
  );
}

function resolveDep(
  loading: boolean,
  snapshot: ConnectivitySnapshot | null,
  dep: DependencyStatus | undefined,
  fallbackError: string | null,
): { state: VisualState; label: string; latencyMs: number | null; detail: string } {
  if (loading && !snapshot) {
    return {
      state: "checking",
      label: "Checking",
      latencyMs: null,
      detail: "Querying backend readiness endpoint...",
    };
  }
  if (dep) {
    return {
      state: dep.status === "ok" ? "ok" : "error",
      label: dep.status === "ok" ? "Connected" : "Degraded",
      latencyMs: dep.latency_ms,
      detail: dep.detail ?? (dep.status === "ok" ? "Healthy" : "Dependency check failed"),
    };
  }
  return {
    state: "error",
    label: "Unreachable",
    latencyMs: null,
    detail: fallbackError ?? "No response from /health/ready",
  };
}

export function SystemStatusPanel({ snapshot, loading, onRefresh }: SystemStatusPanelProps) {
  const isReady = snapshot?.ready?.status === "ready" && snapshot.readyHttpStatus === 200;
  const isLive = snapshot?.live?.status === "ok" && snapshot.liveHttpStatus === 200;

  const liveState: VisualState = loading && !snapshot ? "checking" : isLive ? "ok" : "error";
  const postgres = resolveDep(loading, snapshot, snapshot?.ready?.checks?.postgres, snapshot?.readyError ?? null);
  const qdrant = resolveDep(loading, snapshot, snapshot?.ready?.checks?.qdrant, snapshot?.readyError ?? null);

  let overallTone = "border-slate-200 bg-slate-50 text-slate-700";
  let overallLabel = "Checking platform connectivity...";
  let OverallIcon = Activity;

  if (snapshot) {
    if (isLive && isReady) {
      overallTone = "border-emerald-200 bg-emerald-50 text-emerald-800";
      overallLabel = "All Phase 1 services are online and ready";
      OverallIcon = CheckCircle2;
    } else if (isLive && !isReady) {
      overallTone = "border-amber-200 bg-amber-50 text-amber-900";
      overallLabel = `Backend is live, but readiness returned HTTP ${snapshot.readyHttpStatus ?? "error"}`;
      OverallIcon = AlertTriangle;
    } else {
      overallTone = "border-rose-200 bg-rose-50 text-rose-800";
      overallLabel = "Backend API is unreachable";
      OverallIcon = XCircle;
    }
  }

  const formattedTime = snapshot
    ? new Date(snapshot.checkedAt).toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      })
    : null;

  return (
    <section aria-labelledby="connectivity-heading" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="connectivity-heading" className="text-lg font-semibold text-slate-900">
            Live Service Connectivity
          </h2>
          <p className="text-sm text-slate-600">
            Real-time checks executed directly against FastAPI{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">/health/live</code>{" "}
            and{" "}
            <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-xs">/health/ready</code>.
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-xs transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          {loading ? "Checking..." : "Re-check now"}
        </button>
      </div>

      <div className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm ${overallTone}`}>
        <div className="flex items-center gap-2 font-medium">
          <OverallIcon className="h-4.5 w-4.5 shrink-0" aria-hidden="true" />
          <span>{overallLabel}</span>
        </div>
        {formattedTime && (
          <span className="font-mono text-xs opacity-80">Last checked: {formattedTime}</span>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <DependencyCard
          title="FastAPI Backend"
          endpointLabel="GET /health/live"
          icon={Server}
          state={liveState}
          statusLabel={liveState === "checking" ? "Checking" : isLive ? "Healthy" : "Unreachable"}
          latencyMs={null}
          detail={
            snapshot?.live
              ? `HTTP ${snapshot.liveHttpStatus} · v${snapshot.live.version}`
              : snapshot?.liveError ?? "Waiting for response..."
          }
        />

        <DependencyCard
          title="PostgreSQL"
          endpointLabel="GET /health/ready → postgres"
          icon={Database}
          state={postgres.state}
          statusLabel={postgres.label}
          latencyMs={postgres.latencyMs}
          detail={postgres.detail}
        />

        <DependencyCard
          title="Qdrant Vector DB"
          endpointLabel="GET /health/ready → qdrant"
          icon={Activity}
          state={qdrant.state}
          statusLabel={qdrant.label}
          latencyMs={qdrant.latencyMs}
          detail={qdrant.detail}
        />
      </div>
    </section>
  );
}

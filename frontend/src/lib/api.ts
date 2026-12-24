export interface LivenessResponse {
  status: "ok";
  service: string;
  version: string;
  environment: string;
  timestamp: string;
}

export interface DependencyStatus {
  status: "ok" | "error";
  latency_ms: number | null;
  detail: string | null;
}

export interface ReadinessResponse {
  status: "ready" | "degraded";
  service: string;
  version: string;
  environment: string;
  timestamp: string;
  checks: Record<string, DependencyStatus>;
}

export interface PlatformInfoResponse {
  name: string;
  version: string;
  phase: string;
  environment: string;
  active_services: string[];
  planned_modules: string[];
}

export interface ConnectivitySnapshot {
  checkedAt: string;
  liveHttpStatus: number | null;
  live: LivenessResponse | null;
  liveError: string | null;
  readyHttpStatus: number | null;
  ready: ReadinessResponse | null;
  readyError: string | null;
  info: PlatformInfoResponse | null;
}

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");

function buildUrl(path: string): string {
  return `${API_BASE}${path}`;
}

export async function fetchConnectivitySnapshot(
  signal?: AbortSignal,
): Promise<ConnectivitySnapshot> {
  const checkedAt = new Date().toISOString();

  let liveHttpStatus: number | null = null;
  let live: LivenessResponse | null = null;
  let liveError: string | null = null;

  let readyHttpStatus: number | null = null;
  let ready: ReadinessResponse | null = null;
  let readyError: string | null = null;

  let info: PlatformInfoResponse | null = null;

  const [liveResult, readyResult, infoResult] = await Promise.allSettled([
    fetch(buildUrl("/health/live"), { cache: "no-store", signal }),
    fetch(buildUrl("/health/ready"), { cache: "no-store", signal }),
    fetch(buildUrl("/api/v1/info"), { cache: "no-store", signal }),
  ]);

  if (liveResult.status === "fulfilled") {
    liveHttpStatus = liveResult.value.status;
    try {
      const payload = (await liveResult.value.json()) as LivenessResponse;
      if (liveResult.value.ok) {
        live = payload;
      } else {
        liveError = `Unexpected HTTP ${liveResult.value.status}`;
      }
    } catch {
      liveError = `Invalid JSON response (HTTP ${liveResult.value.status})`;
    }
  } else {
    liveError = liveResult.reason instanceof Error ? liveResult.reason.message : "Network error";
  }

  if (readyResult.status === "fulfilled") {
    readyHttpStatus = readyResult.value.status;
    try {
      // Backend returns valid ReadinessResponse JSON for both 200 and 503
      ready = (await readyResult.value.json()) as ReadinessResponse;
    } catch {
      readyError = `Invalid JSON response (HTTP ${readyResult.value.status})`;
    }
  } else {
    readyError =
      readyResult.reason instanceof Error ? readyResult.reason.message : "Network error";
  }

  if (infoResult.status === "fulfilled" && infoResult.value.ok) {
    try {
      info = (await infoResult.value.json()) as PlatformInfoResponse;
    } catch {
      info = null;
    }
  }

  return {
    checkedAt,
    liveHttpStatus,
    live,
    liveError,
    readyHttpStatus,
    ready,
    readyError,
    info,
  };
}

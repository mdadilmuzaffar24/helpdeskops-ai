import type {
  AgentChatResponse,
  AgentRunDetail,
  AgentRunsResponse,
  AgentStatsResponse,
  AgentVoiceResponse,
  EmployeeMeResponse,
  EvalReportsResponse,
  KnowledgeDocumentsResponse,
  KnowledgeSearchResponse,
  KnowledgeStatsResponse,
  LivenessResponse,
  PlatformInfoResponse,
  ReadinessResponse,
  TicketsListResponse,
} from "../types/api";

const API_BASE = (import.meta.env.VITE_API_BASE_URL ?? "").replace(/\/+$/, "");

function url(path: string): string {
  return `${API_BASE}${path}`;
}

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url(path), {
    cache: "no-store",
    ...init,
  });
  if (!response.ok) {
    let message = `Request failed (HTTP ${response.status})`;
    try {
      const payload = (await response.json()) as { detail?: string };
      if (typeof payload?.detail === "string") {
        message = payload.detail;
      }
    } catch {
      // keep default HTTP message
    }
    throw new ApiError(response.status, message);
  }
  return (await response.json()) as T;
}

export const api = {
  getLive: (signal?: AbortSignal) => requestJson<LivenessResponse>("/health/live", { signal }),
  getReady: async (signal?: AbortSignal): Promise<{ httpStatus: number; data: ReadinessResponse }> => {
    const res = await fetch(url("/health/ready"), { cache: "no-store", signal });
    const data = (await res.json()) as ReadinessResponse;
    return { httpStatus: res.status, data };
  },
  getInfo: (signal?: AbortSignal) => requestJson<PlatformInfoResponse>("/api/v1/info", { signal }),

  getKnowledgeStats: (signal?: AbortSignal) =>
    requestJson<KnowledgeStatsResponse>("/api/v1/knowledge/stats", { signal }),
  getKnowledgeDocuments: (
    params?: { department?: string; category?: string; limit?: number; offset?: number },
    signal?: AbortSignal,
  ) => {
    const qs = new URLSearchParams();
    if (params?.department) qs.set("department", params.department);
    if (params?.category) qs.set("category", params.category);
    if (params?.limit) qs.set("limit", String(params.limit));
    if (params?.offset) qs.set("offset", String(params.offset));
    const suffix = qs.toString() ? `?${qs.toString()}` : "";
    return requestJson<KnowledgeDocumentsResponse>(`/api/v1/knowledge/documents${suffix}`, { signal });
  },
  searchKnowledge: (
    body: { query: string; department?: string; category?: string; top_k?: number },
    signal?: AbortSignal,
  ) =>
    requestJson<KnowledgeSearchResponse>("/api/v1/knowledge/search", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    }),

  agentChat: (
    body: { question: string; client_request_id?: string; session_id?: string },
    signal?: AbortSignal,
  ) =>
    requestJson<AgentChatResponse>("/api/v1/agent/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    }),

  agentVoice: (
    audioBlob: Blob,
    filename: string,
    opts?: { client_request_id?: string; session_id?: string },
    signal?: AbortSignal,
  ) => {
    const form = new FormData();
    form.append("audio", audioBlob, filename);
    if (opts?.client_request_id) form.append("client_request_id", opts.client_request_id);
    if (opts?.session_id) form.append("session_id", opts.session_id);
    return requestJson<AgentVoiceResponse>("/api/v1/agent/voice", {
      method: "POST",
      body: form,
      signal,
    });
  },

  getAgentStats: (signal?: AbortSignal) =>
    requestJson<AgentStatsResponse>("/api/v1/agent/stats", { signal }),
  getAgentRuns: (limit = 20, signal?: AbortSignal) =>
    requestJson<AgentRunsResponse>(`/api/v1/agent/runs?limit=${limit}`, { signal }),
  getAgentRun: (runId: string, signal?: AbortSignal) =>
    requestJson<AgentRunDetail>(`/api/v1/agent/runs/${encodeURIComponent(runId)}`, { signal }),

  getEmployeeMe: (signal?: AbortSignal) =>
    requestJson<EmployeeMeResponse>("/api/v1/employee/me", { signal }),
  getTickets: (limit = 20, signal?: AbortSignal) =>
    requestJson<TicketsListResponse>(`/api/v1/tickets?limit=${limit}`, { signal }),
  getEvaluations: (signal?: AbortSignal) =>
    requestJson<EvalReportsResponse>("/api/v1/evaluations", { signal }),
};

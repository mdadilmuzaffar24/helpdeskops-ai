import type { CitationItem, TraceStep } from "../types/api";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  origin: "text" | "voice";
  text: string;
  timestamp: string;
  status?: string;
  route?: string;
  generationMode?: string;
  guardrailOutcome?: string;
  citations?: CitationItem[];
  toolSummary?: Record<string, unknown> | null;
  trace?: TraceStep[];
  processingMs?: number;
  transcriptionMs?: number;
  sttModel?: string;
  redactedCategories?: string[];
  runId?: string;
  isError?: boolean;
}

const STORAGE_KEY = "helpdeskops_demo_chat_v1";
const SCHEMA_VERSION = 1;
const MAX_MESSAGES = 40;
const MAX_STORAGE_BYTES = 120_000;
const MAX_TEXT_LENGTH = 4_000;

const ALLOWED_TOOL_SUMMARY_KEYS = new Set([
  "tool_name",
  "ticket_id",
  "status",
  "category",
  "priority",
]);

interface StoredChatPayload {
  schemaVersion: number;
  messages: ChatMessage[];
}

/**
 * Conservative client-side sanitization applied ONLY before persisting
 * typed user questions in tab-scoped sessionStorage (because POST /api/v1/agent/chat
 * does not return a backend-sanitized copy of the user prompt).
 *
 * IMPORTANT: Pattern-based client-side redaction is NOT exhaustive DLP and is
 * approved only for this synthetic-data demonstration workspace.
 */
export function sanitizeTextForStorage(raw: string): string {
  return raw
    .replace(/\bgsk_[A-Za-z0-9_-]{8,}\b/g, "[REDACTED_API_KEY]")
    .replace(/\bsk-[A-Za-z0-9_-]{12,}\b/g, "[REDACTED_API_KEY]")
    .replace(/\bBearer\s+[A-Za-z0-9._-]{10,}\b/gi, "Bearer [REDACTED_TOKEN]")
    .replace(
      /\b(password|passwd|secret|api[_-]?key|token)\s*[:=]\s*\S+/gi,
      "$1=[REDACTED]",
    )
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "[REDACTED_EMAIL]")
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, "[REDACTED_ID]")
    .replace(/\b(?:\d[ -]?){13,19}\b/g, "[REDACTED_NUMBER]")
    .replace(/(?:\+\d{1,3}[\s-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}\b/g, "[REDACTED_PHONE]")
    .slice(0, MAX_TEXT_LENGTH);
}

function sanitizeToolSummary(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!ALLOWED_TOOL_SUMMARY_KEYS.has(k)) continue;
    if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
      out[k] = typeof v === "string" ? v.slice(0, 120) : v;
    }
  }
  return Object.keys(out).length > 0 ? out : null;
}

function sanitizeCitation(raw: unknown): CitationItem | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const c = raw as Record<string, unknown>;
  if (
    typeof c.citation_id !== "string" ||
    typeof c.chunk_id !== "string" ||
    typeof c.document_id !== "string" ||
    typeof c.title !== "string" ||
    typeof c.similarity_score !== "number"
  ) {
    return null;
  }
  return {
    citation_id: c.citation_id.slice(0, 32),
    chunk_id: c.chunk_id.slice(0, 128),
    document_id: c.document_id.slice(0, 64),
    title: c.title.slice(0, 200),
    department: typeof c.department === "string" ? c.department.slice(0, 32) : "",
    version: typeof c.version === "string" ? c.version.slice(0, 32) : "",
    section_heading: typeof c.section_heading === "string" ? c.section_heading.slice(0, 200) : "",
    source_filename: typeof c.source_filename === "string" ? c.source_filename.slice(0, 200) : "",
    source_reference: typeof c.source_reference === "string" ? c.source_reference.slice(0, 240) : "",
    excerpt: typeof c.excerpt === "string" ? c.excerpt.slice(0, 1_200) : "",
    similarity_score: Number.isFinite(c.similarity_score) ? c.similarity_score : 0,
  };
}

function sanitizeTraceStep(raw: unknown): TraceStep | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const t = raw as Record<string, unknown>;
  if (
    typeof t.order !== "number" ||
    typeof t.node !== "string" ||
    typeof t.status !== "string" ||
    typeof t.duration_ms !== "number"
  ) {
    return null;
  }
  return {
    order: t.order,
    node: t.node.slice(0, 80),
    status: t.status.slice(0, 40),
    started_at: typeof t.started_at === "string" ? t.started_at.slice(0, 64) : "",
    ended_at: typeof t.ended_at === "string" ? t.ended_at.slice(0, 64) : "",
    duration_ms: Number.isFinite(t.duration_ms) ? t.duration_ms : 0,
    route: typeof t.route === "string" ? t.route.slice(0, 64) : null,
    tool_name: typeof t.tool_name === "string" ? t.tool_name.slice(0, 64) : null,
    tool_status: typeof t.tool_status === "string" ? t.tool_status.slice(0, 40) : null,
    guardrail_outcome:
      typeof t.guardrail_outcome === "string" ? t.guardrail_outcome.slice(0, 64) : null,
  };
}

function toPersistableMessage(msg: ChatMessage): ChatMessage | null {
  // Never persist transient error bubbles.
  if (msg.isError) return null;
  // Apply conservative client-side pattern redaction before persisting display text.
  // Voice user messages already contain the backend-returned safe_transcript;
  // assistant answers are already redacted server-side; this adds defense-in-depth
  // for typed prompts since /api/v1/agent/chat does not echo a sanitized prompt.
  const safeText = sanitizeTextForStorage(msg.text);

  const safeMsg: ChatMessage = {
    id: msg.id.slice(0, 80),
    role: msg.role,
    origin: msg.origin,
    text: safeText,
    timestamp: msg.timestamp.slice(0, 32),
  };

  if (typeof msg.status === "string") safeMsg.status = msg.status.slice(0, 64);
  if (typeof msg.route === "string") safeMsg.route = msg.route.slice(0, 64);
  if (typeof msg.generationMode === "string") {
    safeMsg.generationMode = msg.generationMode.slice(0, 64);
  }
  if (typeof msg.guardrailOutcome === "string") {
    safeMsg.guardrailOutcome = msg.guardrailOutcome.slice(0, 64);
  }
  if (typeof msg.runId === "string") safeMsg.runId = msg.runId.slice(0, 80);
  if (typeof msg.processingMs === "number" && Number.isFinite(msg.processingMs)) {
    safeMsg.processingMs = msg.processingMs;
  }
  if (typeof msg.transcriptionMs === "number" && Number.isFinite(msg.transcriptionMs)) {
    safeMsg.transcriptionMs = msg.transcriptionMs;
  }
  if (typeof msg.sttModel === "string") safeMsg.sttModel = msg.sttModel.slice(0, 80);
  if (Array.isArray(msg.redactedCategories)) {
    safeMsg.redactedCategories = msg.redactedCategories
      .filter((x): x is string => typeof x === "string")
      .slice(0, 10)
      .map((x) => x.slice(0, 40));
  }
  if (Array.isArray(msg.citations)) {
    const valid = msg.citations.map(sanitizeCitation).filter((x): x is CitationItem => x !== null);
    if (valid.length > 0) safeMsg.citations = valid.slice(0, 8);
  }
  const toolSummary = sanitizeToolSummary(msg.toolSummary);
  if (toolSummary) safeMsg.toolSummary = toolSummary;
  if (Array.isArray(msg.trace)) {
    const validTrace = msg.trace.map(sanitizeTraceStep).filter((x): x is TraceStep => x !== null);
    if (validTrace.length > 0) safeMsg.trace = validTrace.slice(0, 20);
  }

  return safeMsg;
}

function validateStoredMessage(raw: unknown): ChatMessage | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const m = raw as Record<string, unknown>;
  if (
    typeof m.id !== "string" ||
    (m.role !== "user" && m.role !== "assistant") ||
    (m.origin !== "text" && m.origin !== "voice") ||
    typeof m.text !== "string" ||
    typeof m.timestamp !== "string"
  ) {
    return null;
  }
  return toPersistableMessage({
    id: m.id,
    role: m.role,
    origin: m.origin,
    text: m.text,
    timestamp: m.timestamp,
    status: typeof m.status === "string" ? m.status : undefined,
    route: typeof m.route === "string" ? m.route : undefined,
    generationMode: typeof m.generationMode === "string" ? m.generationMode : undefined,
    guardrailOutcome: typeof m.guardrailOutcome === "string" ? m.guardrailOutcome : undefined,
    runId: typeof m.runId === "string" ? m.runId : undefined,
    processingMs: typeof m.processingMs === "number" ? m.processingMs : undefined,
    transcriptionMs: typeof m.transcriptionMs === "number" ? m.transcriptionMs : undefined,
    sttModel: typeof m.sttModel === "string" ? m.sttModel : undefined,
    redactedCategories: Array.isArray(m.redactedCategories) ? m.redactedCategories : undefined,
    citations: Array.isArray(m.citations) ? (m.citations as CitationItem[]) : undefined,
    toolSummary:
      m.toolSummary && typeof m.toolSummary === "object" && !Array.isArray(m.toolSummary)
        ? (m.toolSummary as Record<string, unknown>)
        : null,
    trace: Array.isArray(m.trace) ? (m.trace as TraceStep[]) : undefined,
  });
}

export function loadStoredChat(): ChatMessage[] {
  try {
    if (typeof window === "undefined" || !window.sessionStorage) return [];
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Partial<StoredChatPayload>;
    if (!parsed || parsed.schemaVersion !== SCHEMA_VERSION || !Array.isArray(parsed.messages)) {
      return [];
    }
    return parsed.messages
      .slice(-MAX_MESSAGES)
      .map(validateStoredMessage)
      .filter((m): m is ChatMessage => m !== null);
  } catch {
    // Handle invalid JSON, blocked storage, or unavailable sessionStorage gracefully.
    return [];
  }
}

export function saveStoredChat(messages: ChatMessage[]): void {
  try {
    if (typeof window === "undefined" || !window.sessionStorage) return;
    const persistable = messages
      .map(toPersistableMessage)
      .filter((m): m is ChatMessage => m !== null)
      .slice(-MAX_MESSAGES);

    if (persistable.length === 0) {
      window.sessionStorage.removeItem(STORAGE_KEY);
      return;
    }

    // Trim oldest messages until payload fits comfortably under MAX_STORAGE_BYTES.
    let trimmed = persistable;
    let serialized = JSON.stringify({ schemaVersion: SCHEMA_VERSION, messages: trimmed });
    while (serialized.length > MAX_STORAGE_BYTES && trimmed.length > 1) {
      trimmed = trimmed.slice(1);
      serialized = JSON.stringify({ schemaVersion: SCHEMA_VERSION, messages: trimmed });
    }
    if (serialized.length <= MAX_STORAGE_BYTES) {
      window.sessionStorage.setItem(STORAGE_KEY, serialized);
    }
  } catch {
    // Ignore QuotaExceededError or restricted storage environments without crashing.
  }
}

export function clearStoredChat(): void {
  try {
    if (typeof window === "undefined" || !window.sessionStorage) return;
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore unavailable storage.
  }
}

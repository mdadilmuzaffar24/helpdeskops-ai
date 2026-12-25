export type NavPage =
  | "overview"
  | "assistant"
  | "knowledge"
  | "employee"
  | "tickets"
  | "insights"
  | "evaluations"
  | "settings";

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

export interface CitationItem {
  citation_id: string;
  chunk_id: string;
  document_id: string;
  title: string;
  department: string;
  version: string;
  section_heading: string;
  source_filename: string;
  source_reference: string;
  excerpt: string;
  similarity_score: number;
}

export interface SearchHit {
  chunk_id: string;
  document_id: string;
  title: string;
  department: string;
  category: string;
  version: string;
  effective_date: string;
  section_heading: string;
  source_filename: string;
  source_reference: string;
  content: string;
  similarity_score: number;
}

export interface KnowledgeSearchResponse {
  request_id: string;
  query: string;
  retrieval_mode: string;
  embedding_model: string;
  has_sufficient_evidence: boolean;
  top_similarity_score: number | null;
  processing_ms: number;
  results: SearchHit[];
}

export interface KnowledgeDocument {
  document_id: string;
  title: string;
  department: string;
  category: string;
  version: string;
  effective_date: string;
  owner: string;
  source_filename: string;
  content_hash: string;
  embedding_model: string;
  chunk_count: number;
}

export interface KnowledgeDocumentsResponse {
  total: number;
  limit: number;
  offset: number;
  documents: KnowledgeDocument[];
}

export interface KnowledgeStatsResponse {
  collection_available: boolean;
  collection_name: string;
  embedding_model: string;
  vector_dimension: number | null;
  distance_metric: string | null;
  total_documents: number;
  total_chunks: number;
  hr_documents: number;
  it_documents: number;
  groq_configured: boolean;
  groq_model: string;
  chunk_size_chars: number;
  chunk_overlap_chars: number;
}

export interface TraceStep {
  order: number;
  node: string;
  status: string;
  started_at: string;
  ended_at: string;
  duration_ms: number;
  route: string | null;
  tool_name: string | null;
  tool_status: string | null;
  guardrail_outcome: string | null;
}

export interface AgentChatResponse {
  run_id: string;
  request_id: string;
  authorized_employee_id: string;
  answer: string;
  status: string;
  intent: string;
  selected_route: string;
  citations: CitationItem[];
  tool_result_summary: Record<string, unknown> | null;
  execution_trace: TraceStep[];
  processing_ms: number;
  generation_mode: string;
  guardrail_outcome: string;
  redacted_categories: string[];
}

export interface AgentVoiceResponse extends AgentChatResponse {
  safe_transcript: string;
  transcript_redacted_categories: string[];
  transcription_ms: number;
  agent_processing_ms: number;
  total_processing_ms: number;
  stt_provider: string;
  stt_model: string;
}

export interface ToolExecutionAudit {
  tool_call_id: string;
  tool_name: string;
  execution_status: string;
  execution_ms: number;
  started_at: string;
  completed_at: string;
}

export interface AgentRunSummary {
  run_id: string;
  request_id: string;
  authorized_employee_id: string;
  execution_status: string;
  intent: string;
  selected_route: string;
  guardrail_outcome: string;
  generation_mode: string;
  processing_ms: number;
  started_at: string;
  completed_at: string;
  tool_names: string[];
}

export interface AgentRunDetail {
  run_id: string;
  request_id: string;
  authorized_employee_id: string;
  execution_status: string;
  intent: string;
  selected_route: string;
  guardrail_outcome: string;
  generation_mode: string;
  processing_ms: number;
  started_at: string;
  completed_at: string;
  tool_executions: ToolExecutionAudit[];
}

export interface AgentRunsResponse {
  authorized_employee_id: string;
  count: number;
  runs: AgentRunSummary[];
}

export interface AgentStatsResponse {
  authorized_employee_id: string;
  total_runs: number;
  avg_processing_ms: number;
  runs_by_route: Record<string, number>;
  runs_by_status: Record<string, number>;
  tool_calls_by_name: Record<string, number>;
}

export interface EmployeeProfile {
  employee_id: string;
  display_name: string;
  department: string;
  employment_status: string;
  role: string;
  joining_date: string;
}

export interface LeaveBalance {
  employee_id: string;
  leave_type: string;
  allocated_days: number;
  used_days: number;
  remaining_days: number;
  updated_at: string;
}

export interface EmployeeMeResponse {
  authorized_employee_id: string;
  auth_mode: string;
  profile: EmployeeProfile;
  leave_balances: LeaveBalance[];
}

export interface SupportTicket {
  ticket_id: string;
  employee_id: string;
  category: string;
  subject: string;
  description: string;
  priority: string;
  status: string;
  created_at: string;
  updated_at: string;
}

export interface TicketsListResponse {
  authorized_employee_id: string;
  count: number;
  tickets: SupportTicket[];
}

export interface EvalReportsResponse {
  phase2_live_groq: Record<string, unknown> | null;
  phase2_extractive: Record<string, unknown> | null;
  phase3_agent: Record<string, unknown> | null;
}

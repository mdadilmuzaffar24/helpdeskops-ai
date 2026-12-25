# HelpDeskOps AI — Technical Architecture

This document provides technical depth complementing the concise overview in [README.md](../README.md). HelpDeskOps AI is a production-oriented **local synthetic-data demonstration** of an enterprise HR and IT service desk platform built across Phases 1–6.

---

## 1. Service Boundaries & Docker Network

All four services run inside Docker Compose on the private bridge network `helpdeskops_internal`. Database and vector store ports are **never published to the host or public internet**.

```mermaid
flowchart LR
    Browser["Browser (127.0.0.1:3000)\nReact 19 + Motion + Recharts\nMediaRecorder + Web Audio + TTS"]
    FE["frontend\nNginx 1.27 Alpine\n127.0.0.1:3000 -> :80\n(10 MB multipart proxy on /api/v1/agent/voice)"]
    BE["backend\nFastAPI (Python 3.12) + LangGraph + FastEmbed\n127.0.0.1:8000 -> :8000"]
    MCP["MCP Subprocess (stdio)\nOfficial Python MCP SDK (mcp==1.9.4)\nNo GROQ_API_KEY or Qdrant keys"]
    PG["postgres\nPostgreSQL 16 Alpine\ninternal :5432\n(helpdeskops_postgres_data)"]
    QD["qdrant\nQdrant v1.13.6\ninternal :6333\n(helpdeskops_qdrant_data)"]
    CACHE["fastembed_cache\n(helpdeskops_fastembed_cache)"]
    GROQ["Groq Cloud API\nopenai/gpt-oss-120b\nwhisper-large-v3-turbo"]

    Browser <-->|"JSON / Multipart Audio (<=30s, <=8MB)"| FE
    FE -->|"/health/ & /api/ same-origin proxy"| BE
    BE <-->|"stdio JSON-RPC"| MCP
    MCP -->|"parameterized SQL"| PG
    BE -->|"migrations, audit logs, readiness"| PG
    BE -->|"qdrant-client (HTTP)"| QD
    BE --- CACHE
    BE -.->|"LLM + Whisper STT (in-memory)"| GROQ
```

### Persistent Volumes (Preserved Across Restarts)
- `helpdeskops_postgres_data` → PostgreSQL 16 data directory (`/var/lib/postgresql/data`)
- `helpdeskops_qdrant_data` → Qdrant collection storage (`/qdrant/storage`)
- `helpdeskops_fastembed_cache` → Cached `BAAI/bge-small-en-v1.5` ONNX model weights (`/app/.cache/fastembed`)

Read-only bind mounts into `backend`:
- `./data/policies:/app/data/policies:ro`
- `./database/migrations:/app/database/migrations:ro`
- `./docs:/app/docs:ro` (serves recorded JSON evaluation snapshots read-only)

---

## 2. Agent Execution Flow (LangGraph `StateGraph`)

Both typed chat (`POST /api/v1/agent/chat`) and voice (`POST /api/v1/agent/voice`) invoke the **exact same `AgentService.run()`** workflow in `backend/app/agent/graph.py`.

```mermaid
flowchart TD
    IN_TXT["POST /api/v1/agent/chat"] --> NORM["normalize_input"]
    IN_AUD["POST /api/v1/agent/voice"] --> VAL["Audio Validation\n(MIME + magic bytes + <=8 MB)"]
    VAL --> STT["Groq Whisper STT\n(whisper-large-v3-turbo, in-memory)"]
    STT --> NORM

    NORM --> GUARD["input_guardrails\n(injection, secrets, SQLi, priv-esc,\ncross-employee, HR/IT domain)"]
    GUARD -->|"blocked"| REF["refusal\n(security / authz / out_of_scope)"]
    GUARD -->|"allowed"| CLS["classify_intent\n(deterministic patterns & allowlist)"]

    CLS -->|"policy_rag"| RAG["policy_rag\n(Qdrant + Groq LLM / extractive fallback)"]
    CLS -->|"employee_profile\nleave_balance\nticket_creation\nticket_status\nticket_list"| MCP["mcp_tool_execution\n(stdio MCP client -> server)"]
    CLS -->|"clarification"| CLR["clarification"]
    CLS -->|"unsupported_request"| UNS["unsupported_request"]
    CLS -->|"refusal"| REF

    RAG --> VAL_EV["validate_evidence"]
    MCP --> VAL_EV
    VAL_EV --> GEN["generate_answer\n(deterministic MCP formatter or RAG result)"]

    GEN --> OG["output_guardrails\n(PII & secret redaction)"]
    CLR --> OG
    UNS --> OG
    REF --> OG

    OG --> FIN["finalize_response\n(sanitized DB audit log)"]
```

### Nine Conditional Routes (`AgentRoute`)
1. `policy_rag` — Semantic Qdrant search + grounded Groq LLM answer or explicit extractive fallback.
2. `employee_profile` — `get_employee_profile` MCP tool.
3. `leave_balance` — `get_leave_balance` MCP tool (supports optional `leave_type`: `annual`, `sick`, `floating_holiday`).
4. `ticket_creation` — `create_ticket` MCP tool (explicit intent only; PII redacted before insert; idempotency key supported).
5. `ticket_status` — `get_ticket_status` MCP tool (enforces `ticket.employee_id == authorized_employee_id`).
6. `ticket_list` — `list_my_tickets` MCP tool (`limit=20` newest; client-side display filter for `active`, `open`, `in_progress` labeled honestly as filtering over the bounded result set).
7. `clarification` — Ambiguous IT problem reports or bare `"support ticket"` phrases (never silently creates a ticket).
8. `refusal` — Security refusal, authorization refusal, or out-of-scope HR/IT domain refusal.
9. `unsupported_request` — Insufficient policy evidence abstention (no fabricated rules).

### Deterministic Intent Routing Highlights (`backend/app/agent/router.py`)
- High-risk tool selection is deterministic (never unconstrained LLM-selected tool names or SQL).
- Supports singular/plural variations (`leave`/`leaves`, `ticket`/`tickets`), HR/IT synonyms (`vacation days`, `pto`, `time off`, `support requests`), and natural spoken phrasing (`"List my active support ticket"`, `"How many leaves do I have remaining?"`, `"Which tickets are still in progress?"`).
- Policy/entitlement exclusions (`entitled to`, `policy`, `accrue`, `carry-forward`, `rules`) prevent policy questions from routing to employee-specific MCP tools.

---

## 3. RAG Ingestion & Retrieval Engine

- **Corpus:** `20` fictional Markdown demonstration policies under `data/policies/` (`10` HR, `10` IT), producing `96` indexed Qdrant chunks.
- **Ingestion CLI:** `python -m app.scripts.ingest_policies` (no public upload endpoint).
  - Validates YAML frontmatter metadata, normalizes text, splits section-aware chunks (`900` chars target, `150` char overlap), computes deterministic IDs and SHA-256 content hashes, batches `BAAI/bge-small-en-v1.5` (`384`-dim) embeddings, upserts into Qdrant (`helpdeskops_policies`), and cleans up stale chunks for superseded versions.
- **Retrieval & Grounding:** Cosine similarity threshold `RAG_MIN_RELEVANCE_SCORE=0.62`, top-k `5`, deduplication, XML-delimited untrusted context (`<policy_context>`, `<employee_question>`), Groq `openai/gpt-oss-120b` JSON output mode (`temperature=0.1`, `max_tokens=450`), citation-ID & factual-token validation (`citation_and_token_validation` — **not** full semantic entailment), honest abstention when evidence is missing, and explicit `extractive_fallback` with synonym-aware topic-overlap gating when Groq is unavailable.

---

## 4. MCP Protocol Integration (`backend/app/mcp/`)

- Uses the **official Python MCP SDK (`mcp==1.9.4`)** over **stdio** JSON-RPC.
- Performs genuine session initialization, tool discovery (`discover_tools()`), and allowlisted invocation (`ALLOWED_MCP_TOOLS`).
- Subprocess environment is minimized: receives PostgreSQL connection parameters only (**never** `GROQ_API_KEY` or Qdrant keys).
- All SQL queries are parameterized; no arbitrary SQL execution or bulk export tool exists.
- **Limitation:** `list_my_tickets` enforces a bounded limit (`1–20`) with no server-side status filter; `active` (`open` or `in_progress`), `open`, and `in_progress` display filters run over those returned rows.

---

## 5. PostgreSQL Relational Schema (`database/migrations/`)

Idempotent versioned migrations tracked in `schema_migrations`:
- `employees` — `employee_id`, `display_name`, `department`, `employment_status`, `role`, `joining_date`.
- `leave_balances` — `employee_id` (FK), `leave_type`, `allocated_days`, `used_days`, `remaining_days` (non-negative & consistency constraints), `updated_at`.
- `support_tickets` — `ticket_id`, `employee_id` (FK), `category`, `subject`, `description`, `priority`, `status`, `idempotency_key`, UTC timestamps.
- `agent_runs` — sanitized execution record (`run_id`, `request_id`, `authorized_employee_id`, `execution_status`, `intent`, `selected_route`, `guardrail_outcome`, `generation_mode`, `processing_ms`, UTC timestamps). No raw queries or secrets stored.
- `tool_executions` — `tool_call_id`, `run_id` (FK), `tool_name`, `execution_status`, `execution_ms`, UTC timestamps.

Synthetic demo seed (`003_seed_demo_data.sql`) populates `E101`–`E105` with `E102` configured as the default server-controlled demo principal (`8.0` remaining annual leave days).

---

## 6. Security & Privacy Boundaries

- **Identity:** Fixed server-controlled demonstration principal (`DEMO_EMPLOYEE_ID=E102`). API schemas intentionally reject client-supplied `employee_id` fields as proof of identity. **Not** enterprise SSO, IdP integration, or production RBAC.
- **Input guardrails:** Deterministic checks for max length, prompt injection, secret extraction, SQL injection, privilege escalation, unauthorized tool requests, cross-employee access (`E101`, etc.), and out-of-scope domains.
- **Output guardrails & PII redaction:** Field allowlists plus regex-based masking (emails, phone numbers, national IDs, payment card-like sequences, API keys, credentials). Redaction also runs prior to ticket database insertion.
- **Voice lifecycle:** MIME + magic-byte validation (`<= 8 MB` backend, `<= 10 MB` Nginx multipart limit, `<= 30 s` client timer), in-memory processing only, raw transcript evaluated by `AgentService.run()` first, redacted `safe_transcript` returned for UI display, TTS speaks only the final validated redacted `answer`.

---

## 7. Frontend Architecture & State Management

Built with **React 19, TypeScript, Vite 6, Tailwind CSS v4, Motion (`motion`), Recharts (`recharts`), and Lucide icons**. Rollup `manualChunks` separates `vendor-charts`, `vendor-motion`, and `vendor-icons` for caching and zero chunk-size warnings.

### Pages (`frontend/src/pages/`)
1. **AI Assistant** *(default)* — Text + voice (`MediaRecorder` + live Web Audio API `<canvas>` waveform attached to the existing `MediaStream`), symbolic TTS equalizer, `SafeMarkdownText` (tables, flattened pipe-delimited fallback, `[S#]` chips; zero `dangerouslySetInnerHTML`), citation cards, trace viewer, copy-safe-answer button, and **New conversation**.
2. **Overview** — Live KPIs (`AnimatedNumber`), Recharts aggregate charts (HR/IT policy donut, agent routes bar chart, ticket status bar chart), system dependency health, and honest `"loaded"` ticket subset labeling.
3. **Knowledge Base** — Policy catalog, semantic search, department filter, expandable metadata (read-only UI; CLI-only ingestion).
4. **Employee Services** — Live MCP-backed profile and animated leave balance rings/bars with explicit fixed-demo-principal disclosure.
5. **Support Tickets** — Filterable ticket table (`limit=20`), `Escape`-dismissible slide-over detail drawer, validated ticket creation modal routed through `POST /api/v1/agent/chat`.
6. **Agent Insights** — Static conceptual architecture reference distinguished from selected run's recorded execution trace and sanitized MCP tool executions.
7. **Evaluations** — Recorded JSON evaluation snapshots loaded from `docs/*.json` (marked distinct from live telemetry and manual voice tests).
8. **Settings** — Light/dark theme, **Reduce interface motion** toggle (`<MotionConfig>` + `.reduce-motion`), Web Speech TTS preferences, and non-sensitive runtime metadata.

### Conversation Persistence (`useAssistantChat` + `chatStorage.ts`)
- Owned at application level inside `App.tsx` so messages and in-flight requests survive page navigation.
- Persists completed display-safe messages in tab-scoped `sessionStorage` (`helpdeskops_demo_chat_v1`, `schemaVersion: 1`, `MAX_MESSAGES=40`, `MAX_STORAGE_BYTES=120_000`).
- Applies conservative client-side pattern redaction before saving typed prompts (since `/api/v1/agent/chat` does not echo a sanitized prompt), allowlists `toolSummary` keys, excludes transient errors, handles invalid JSON/schema/quota/unavailable storage safely, and uses a monotonic `generationRef` to discard stale responses after **New conversation**.
- **Strictly single-turn:** No chat history is ever sent to the backend, and restoring history never replays requests, triggers MCP calls, or starts audio playback.

---

## 8. Known Architectural Limitations

- Fixed demo principal `E102` (not enterprise SSO/RBAC).
- Single PostgreSQL application role (`helpdeskops_app`) shared by migrations and MCP tools.
- Pattern-based guardrails, PII redaction, and deterministic intent regexes are defense-in-depth — not comprehensive DLP or universal NLU.
- `citation_and_token_validation` checks citation IDs and factual tokens — not full semantic entailment.
- Groq LLM dependency (transient `HTTP 400` observed once during manual voice testing triggered clean `extractive_fallback`; upstream response body is intentionally omitted from logs).
- Bounded `list_my_tickets` limit (`20`) without server-side status filtering.
- Single-turn agent processing (no multi-turn LLM memory).
- Browser TTS availability and autoplay depend on OS/browser policies.

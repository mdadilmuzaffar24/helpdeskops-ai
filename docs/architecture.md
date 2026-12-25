# HelpDeskOps AI — Architecture

## Overview

HelpDeskOps AI is a production-oriented demonstration of an enterprise HR and IT service desk platform using **fictional company policies and fictional employee records**:
- **Phase 1 (Complete):** Docker Compose foundation, FastAPI backend, React/TypeScript/Tailwind frontend via Nginx, PostgreSQL 16, Qdrant v1.13.6, internal network isolation, localhost-only bindings, and live health probes.
- **Phase 2 (Complete):** Source-grounded RAG & Policy Knowledge Engine (`20` fictional HR/IT policies, `96` chunks, `FastEmbed BAAI/bge-small-en-v1.5`, `384`-dim cosine search, Groq `openai/gpt-oss-120b`, extractive fallback, citation & factual-token validation).
- **Phase 3 (Complete):** LangGraph conditional `StateGraph` (`9` routes), official Python MCP SDK stdio server/client backed by PostgreSQL (`5` typed tools), server-controlled demo principal (`E102`), deterministic input/output security guardrails, PII redaction, ticket persistence with idempotency, and sanitized execution audit traces.
- **Phase 4 (Active):** Groq Whisper STT (`whisper-large-v3-turbo`) feeding into the identical `AgentService.run()` workflow, browser Web Speech `SpeechSynthesis` TTS, and a full 8-page responsive React/TypeScript/Tailwind enterprise SaaS workspace with light/dark theme.

## Container & Voice Architecture

```mermaid
flowchart LR
    Browser["Browser (127.0.0.1:3000)<br/>React 19 + MediaRecorder + Web Speech TTS"]
    FE["frontend<br/>Nginx 1.27 Alpine<br/>(10 MB multipart proxy on /api/v1/agent/voice)"]
    BE["backend<br/>FastAPI + LangGraph + FastEmbed<br/>127.0.0.1:8000 → :8000"]
    MCP["MCP Subprocess (stdio)<br/>Official Python MCP SDK<br/>(no GROQ_API_KEY passed)"]
    PG["postgres<br/>PostgreSQL 16 Alpine<br/>internal :5432"]
    QD["qdrant<br/>Qdrant v1.13.6<br/>internal :6333"]
    GROQ["Groq Cloud API<br/>(openai/gpt-oss-120b &<br/>whisper-large-v3-turbo)"]

    Browser <-->|"text / audio (<=30s, <=8MB) / JSON"| FE
    FE -->|"/health/ & /api/ proxy"| BE
    BE <-->|"stdio JSON-RPC"| MCP
    MCP -->|"parameterized SQL"| PG
    BE -->|"audit / migrations / readiness"| PG
    BE -->|"qdrant-client"| QD
    BE -.->|"LLM + Whisper STT (in-memory)"| GROQ
```

## Shared Text & Voice Guardrail Flow

```mermaid
flowchart TD
    TXT["POST /api/v1/agent/chat"] --> AG["Shared AgentService.run()<br/>(LangGraph StateGraph)"]
    AUD["POST /api/v1/agent/voice"] --> VAL["Audio Validator<br/>(MIME + magic bytes + <=8 MB)"]
    VAL --> STT["Groq Whisper STT<br/>(whisper-large-v3-turbo, in-memory)"]
    STT --> AG
    AG --> NORM["normalize_input → input_guardrails"]
    NORM -->|"blocked"| REF["refusal (security / authz / out_of_scope)"]
    NORM -->|"allowed"| CLS["classify_intent (deterministic allowlist)"]
    CLS --> RAG["policy_rag (Qdrant + Groq/fallback)"]
    CLS --> MCP["mcp_tool_execution (stdio → PostgreSQL)"]
    CLS --> CLR["clarification / unsupported_request"]
    RAG --> OG["output_guardrails (PII/secret redaction)"]
    MCP --> OG
    CLR --> OG
    REF --> OG
    OG --> FIN["finalize_response + sanitized DB audit"]
    FIN --> RED_T["safe_transcript redacted for UI display"]
    RED_T --> TTS["Browser SpeechSynthesis (final redacted answer only)"]
```

## Frontend Pages (`frontend/src/pages/`)

1. **AI Assistant** *(default)* — Text + microphone recording (`MediaRecorder`), safe React rendering (no `dangerouslySetInnerHTML`), citation cards with expandable excerpts, MCP tool badges, inline execution trace viewer, Play/Pause/Stop TTS playback, external STT privacy disclosure, and New Conversation.
2. **Overview** — Real live KPIs from `/knowledge/stats`, `/agent/stats`, `/tickets`, and `/health/ready` plus HR/IT distribution bar and route breakdown.
3. **Knowledge Base** — Indexed policy catalog, semantic search, department filter, and document detail view (CLI-only ingestion; no public upload).
4. **Employee Services** — Live MCP-backed `/employee/me` profile and leave balances (no hardcoded `E102` balance, no employee switcher).
5. **Support Tickets** — Live MCP-backed `/tickets` table with status/priority filters, detail drawer, and validated ticket creation modal through `POST /api/v1/agent/chat`.
6. **Agent Insights** — Real PostgreSQL audit history (`/api/v1/agent/runs` + `/{run_id}`) and actual MCP tool execution details.
7. **Evaluations** — Loaded directly from captured `docs/phase*_eval*.json` snapshots (clearly marked as recorded evaluations, not live production metrics).
8. **Settings** — Working light/dark theme toggle, TTS enable/disable, auto-play voice toggle, browser voice selector, speech rate slider (`0.75–1.5x`), and non-sensitive runtime metadata.

## Security & Privacy Notes

- Audio uploads are validated by **both** MIME type and binary magic-byte signature, capped at `8 MB` server-side (`10 MB` Nginx limit for multipart overhead) and `30 seconds` client-side, processed strictly **in memory**, and never saved to disk.
- Uploaded audio is processed by the configured external **Groq Whisper** provider; users are informed in the UI to use fictional data only.
- Raw transcripts are passed directly to `AgentService.run()` so input guardrails and authorization evaluate the exact spoken words first; PII/secrets are then redacted in `safe_transcript` before returning to the UI.
- Browser TTS speaks **only** the final validated and redacted `answer` text.
- Demo identity `DEMO_EMPLOYEE_ID=E102` is **not** enterprise authentication/SSO/RBAC. Pattern-based guardrails, PII redaction, and `citation_and_token_validation` are defense-in-depth, not comprehensive security guarantees.

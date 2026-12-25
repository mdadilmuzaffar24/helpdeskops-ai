# HelpDeskOps AI — Architecture

## Overview

HelpDeskOps AI is a production-oriented demonstration of an enterprise HR & IT service desk platform using **fictional company policies and fictional employee data**:
- **Phase 1 (Complete):** Docker Compose foundation, FastAPI backend, React/TypeScript/Tailwind frontend via Nginx, PostgreSQL 16, Qdrant v1.13.6, internal network isolation, localhost-only bindings, and live health probes.
- **Phase 2 (Complete):** Source-grounded RAG & Policy Knowledge Engine (`20` fictional HR/IT policies, `96` chunks, `FastEmbed BAAI/bge-small-en-v1.5`, `384`-dim cosine search, Groq `openai/gpt-oss-120b`, extractive fallback, citation & factual-token validation).
- **Phase 3 (Active):** Agentic AI orchestration via **LangGraph**, genuine **official Python MCP SDK** stdio server/client backed by PostgreSQL, deterministic input/output security guardrails, PII redaction, server-controlled demo principal (`E102`), ticket persistence with idempotency, and sanitized execution audit traces.

## Container & Network Topology

```mermaid
flowchart LR
    Host["Host Machine (127.0.0.1 only)"]
    FE["frontend<br/>Nginx 1.27 Alpine<br/>127.0.0.1:3000 → :80"]
    BE["backend<br/>FastAPI + LangGraph + FastEmbed<br/>127.0.0.1:8000 → :8000"]
    MCP["MCP Subprocess (stdio)<br/>Official Python MCP SDK<br/>(no GROQ_API_KEY passed)"]
    PG["postgres<br/>PostgreSQL 16 Alpine<br/>internal :5432"]
    QD["qdrant<br/>Qdrant v1.13.6<br/>internal :6333"]
    GROQ["Groq Cloud API<br/>(openai/gpt-oss-120b)"]

    Host --> FE
    Host --> BE
    FE -->|"/health/ & /api/ proxy"| BE
    BE <-->|"stdio JSON-RPC (initialize, list_tools, call_tool)"| MCP
    MCP -->|"parameterized SQL"| PG
    BE -->|"audit_runs / migrations / readiness"| PG
    BE -->|"qdrant-client (query_points)"| QD
    BE -.->|"constrained policy Q&A"| GROQ
```

## Phase 3 LangGraph Conditional Routing Diagram

```mermaid
flowchart TD
    IN["POST /api/v1/agent/chat<br/>(Reusable AgentService — Voice STT ready in Phase 4)"]
    NORM["1. normalize_input"]
    IG["2. input_guardrails<br/>(injection, SQLi, secrets, authz, domain)"]
    CLS["3. classify_intent<br/>(deterministic allowlist & arg extraction)"]
    RAG["policy_rag<br/>(Phase 2 KnowledgeService → Qdrant)"]
    MCP["mcp_tool_execution<br/>(stdio MCP ClientSession → PostgreSQL)"]
    CLR["clarification"]
    REF["refusal"]
    UNS["unsupported_request"]
    VAL["validate_evidence"]
    GEN["generate_answer<br/>(deterministic for DB / RAG+Groq for policy)"]
    OG["output_guardrails<br/>(pattern-based PII & secret redaction)"]
    FIN["finalize_response<br/>(persist sanitized agent_runs + tool_executions)"]

    IN --> NORM --> IG
    IG -->|"allowed"| CLS
    IG -->|"blocked"| REF --> OG
    CLS -->|"policy_rag"| RAG --> VAL
    CLS -->|"employee_profile / leave_balance /<br/>ticket_creation / ticket_status / ticket_list"| MCP --> VAL
    CLS -->|"clarification"| CLR --> OG
    CLS -->|"unsupported_request"| UNS --> OG
    VAL --> GEN --> OG --> FIN
```

## PostgreSQL Domain & Audit Schema

Applied via versioned, idempotent SQL migrations (`database/migrations/002_domain_schema.sql`, `003_seed_demo_data.sql`) tracked in `schema_migrations`:

| Table | Purpose | Key Constraints |
| --- | --- | --- |
| `schema_migrations` | Versioned migration tracking + SHA-256 checksum | PK `version` |
| `employees` | Non-sensitive org fields (`E101`–`E105`) | PK `employee_id` (`^E[0-9]{3,6}$`) |
| `leave_balances` | Allocated, used, remaining leave days (`E102` annual = `8.00`) | PK `(employee_id, leave_type)`, `CHECK (remaining = allocated - used)` |
| `support_tickets` | Persisted HR/IT tickets (`TKT-1001+` sequence) | FK `employee_id`, unique `(employee_id, idempotency_key)` |
| `agent_runs` | Sanitized run metadata (no raw sensitive query text) | PK `run_id`, FK `authorized_employee_id` |
| `tool_executions` | Sanitized MCP tool call timing & outcome | PK `tool_call_id`, FK `run_id` |

## Security & Authorization Boundaries (Honest Scope)

| Control | Implementation | Limitation |
| --- | --- | --- |
| Demo principal | Server-controlled `DEMO_EMPLOYEE_ID=E102`; untrusted prompt/body IDs refused. | **Not** enterprise SSO, identity-provider auth, or production RBAC. |
| Dual-boundary authz | Enforced in both `input_guardrails.py` and every MCP tool inside `app/mcp/server.py`. | Uses single app DB role (`helpdeskops_app`); dedicated split DB role recommended for production. |
| MCP isolation | Local stdio subprocess; minimal env with **only** PostgreSQL vars (no `GROQ_API_KEY`, no `QDRANT_API_KEY`); no public port. | Same OS user inside backend container. |
| Input guardrails | Deterministic checks for prompt injection, secret extraction, SQLi, admin impersonation, unauthorized tools, cross-employee access, HR/IT domain scope. | Pattern-based; cannot catch every novel adversarial phrasing. |
| Output guardrails & PII | Regex redaction for emails, phones, SSN-like IDs, payment cards, IBAN/bank accounts, API keys, secrets, and optional peer employee IDs. Applied to answers, excerpts, ticket descriptions before DB insert, tool summaries, and Phase 2 `/knowledge/*` endpoints. | Pattern-based defense-in-depth; not exhaustive global DLP. |
| RAG grounding | `citation_and_token_validation` checks source IDs and extracted numeric/date/currency/policy-ID tokens against cited excerpts. | Not full semantic entailment; does not guarantee hallucination-free prose. |

## Deferred to Later Phases

- **Phase 4:** Groq Whisper STT (`whisper-large-v3-turbo`) voice interface reusing `AgentService`, plus full interactive service desk frontend workspace with live trace visualization.
- **Phase 5:** End-to-end automated testing, CI/CD, split DB roles, real auth/RBAC, and deployment hardening.

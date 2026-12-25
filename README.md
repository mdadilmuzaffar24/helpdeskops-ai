# HelpDeskOps AI — Intelligent Enterprise HR & IT Service Desk Platform

Production-oriented demonstration of an enterprise HR and IT service desk platform combining **semantic RAG (Qdrant + FastEmbed)**, **LangGraph agentic orchestration**, **official Python MCP SDK tooling over PostgreSQL**, **deterministic security guardrails**, and **PII redaction** — using strictly **fictional policies and fictional employee records**.

> **Current Status:** **Phase 3 — Agentic AI, MCP, Employee Services & Security Guardrails** implemented.  
> *(Demonstration milestone, not enterprise-certified: uses a fixed server-controlled demo principal `E102`, not SSO/RBAC; voice STT/TTS and the full frontend redesign are deferred to Phase 4.)*

---

## Key Capabilities

- **Phase 1 — Infrastructure:** React/TypeScript/Vite/Tailwind UI via Nginx, FastAPI backend, PostgreSQL 16, Qdrant v1.13.6, localhost-only port bindings, internal Docker network, persistent volumes, live `/health/live` & `/health/ready`.
- **Phase 2 — RAG Policy Knowledge Engine:** 20 fictional HR/IT policies (`96` chunks), `FastEmbed BAAI/bge-small-en-v1.5` (`384`-dim), persistent model cache, Groq `openai/gpt-oss-120b` + extractive fallback, citation & factual-token validation.
- **Phase 3 — Agentic Service Desk & MCP:**
  - **Versioned PostgreSQL migrations** (`schema_migrations`, `employees`, `leave_balances`, `support_tickets`, `agent_runs`, `tool_executions`) applied safely to the existing volume without resetting data.
  - **Synthetic demo dataset:** 5 fictional employees (`E101`–`E105`), **`E102` (Jordan Patel)** configured as default demo principal with **`8.00` remaining annual leave days**, plus 4 seeded tickets.
  - **Official Python MCP SDK (`mcp==1.9.4`) over stdio:** Genuine protocol initialization, `tools/list` discovery, and `tools/call` invocation with **minimal subprocess env** (no `GROQ_API_KEY` or unrelated secrets passed).
  - **5 typed PostgreSQL-backed MCP tools:** `get_employee_profile`, `get_leave_balance`, `create_ticket`, `get_ticket_status`, `list_my_tickets`.
  - **Real LangGraph `StateGraph` (`langgraph==0.4.8`):** Bounded conditional routing across `policy_rag`, `employee_profile`, `leave_balance`, `ticket_creation`, `ticket_status`, `ticket_list`, `clarification`, `refusal`, and `unsupported_request`.
  - **Security guardrails & PII redaction:** Blocks prompt injection, secret extraction, SQLi, admin impersonation, cross-employee access, unauthorized tools, and out-of-scope trivia; redacts supported PII/secret patterns before ticket DB insertion and in user-facing responses. Also enforced on Phase 2 `/api/v1/knowledge/{search,ask}` endpoints.
  - **Voice-ready:** Reusable `AgentService.run(...)` decouples the LangGraph workflow from HTTP so Phase 4 STT feeds into the identical graph and security layer.

See [docs/architecture.md](docs/architecture.md) for container and LangGraph Mermaid diagrams.

---

## API Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/health/live`, `/health/ready` | Liveness and live PostgreSQL + Qdrant readiness |
| `GET` | `/api/v1/info` | Runtime metadata and active/planned modules |
| `POST` | `/api/v1/knowledge/search` | Guardrailed semantic policy search |
| `POST` | `/api/v1/knowledge/ask` | Guardrailed, cited policy Q&A (Groq + fallback) |
| `GET` | `/api/v1/knowledge/documents` | Paginated indexed policy document list |
| `GET` | `/api/v1/knowledge/stats` | Real Qdrant collection & model stats |
| `POST` | `/api/v1/agent/chat` | Main LangGraph + MCP + RAG agent endpoint (no untrusted `employee_id`) |
| `GET` | `/api/v1/agent/runs/{run_id}` | Principal-scoped sanitized run audit & tool executions |
| `GET` | `/api/v1/agent/stats` | Real PostgreSQL-backed agent statistics |
| `GET` | `/api/v1/employee/me` | Authorized demo principal profile & leave balances via MCP |
| `GET` | `/api/v1/tickets` | Authorized employee's tickets via MCP |

Interactive Swagger docs: http://127.0.0.1:8000/docs

---

## Quick Start & Migration Commands (PowerShell)

```powershell
# 1. Validate and rebuild backend only (preserves existing DB & Qdrant volumes)
docker compose config --quiet
docker compose up --build -d --no-deps backend

# 2. Apply versioned PostgreSQL migrations (idempotent — safe to re-run)
docker exec helpdeskops-backend python -m app.scripts.migrate_db

# 3. Ingest fictional HR/IT policies into Qdrant (idempotent)
docker exec helpdeskops-backend python -m app.scripts.ingest_policies

# 4. Check health across all 4 services
docker compose ps
```

> Never run `docker compose down -v` unless you intentionally want to wipe persistent volumes.

---

## Testing & Evaluation Commands (PowerShell)

```powershell
# Run full Phase 1–3 pytest suite (unit + live PostgreSQL/MCP/Qdrant/FastAPI integration)
docker run --rm -u root --network helpdeskops_internal --env-file .env `
  -e "APP_NAME=HelpDeskOps AI" -e "APP_VERSION=0.1.0" -e "ENVIRONMENT=development" `
  -e PYTHONPATH=/app -e POSTGRES_HOST=postgres -e QDRANT_URL=http://qdrant:6333 `
  -e QDRANT_COLLECTION_NAME=helpdeskops_policies -e EMBEDDING_MODEL=BAAI/bge-small-en-v1.5 `
  -e FASTEMBED_CACHE_PATH=/app/.cache/fastembed -e RAG_POLICIES_DIR=/app/data/policies `
  -e DB_MIGRATIONS_DIR=/app/database/migrations -e RAG_MIN_RELEVANCE_SCORE=0.62 -e DEMO_EMPLOYEE_ID=E102 `
  -v "${PWD}/data/policies:/app/data/policies:ro" -v "${PWD}/database/migrations:/app/database/migrations:ro" `
  -v "${PWD}/tests:/tests:ro" -v "${PWD}/backend/requirements-dev.txt:/tmp/requirements-dev.txt:ro" `
  -v "helpdeskops_fastembed_cache:/app/.cache/fastembed" `
  helpdeskops-ai-backend sh -c "pip install --no-cache-dir -q -r /tmp/requirements-dev.txt && pytest -c /dev/null -o asyncio_mode=auto -o asyncio_default_fixture_loop_scope=function -o cache_dir=/tmp/.pytest_cache /tests/backend -v"

# Run the 10-question end-to-end agent evaluation
docker run --rm --network helpdeskops_internal --env-file .env `
  -e "APP_NAME=HelpDeskOps AI" -e POSTGRES_HOST=postgres -e QDRANT_URL=http://qdrant:6333 `
  -e QDRANT_COLLECTION_NAME=helpdeskops_policies -e EMBEDDING_MODEL=BAAI/bge-small-en-v1.5 `
  -e FASTEMBED_CACHE_PATH=/app/.cache/fastembed -e RAG_POLICIES_DIR=/app/data/policies `
  -e DB_MIGRATIONS_DIR=/app/database/migrations -e RAG_MIN_RELEVANCE_SCORE=0.62 -e DEMO_EMPLOYEE_ID=E102 `
  -v "${PWD}/data/policies:/app/data/policies:ro" -v "${PWD}/database/migrations:/app/database/migrations:ro" `
  -v "${PWD}/tests:/tests:ro" -v "${PWD}/docs:/docs" `
  -v "helpdeskops_fastembed_cache:/app/.cache/fastembed" `
  helpdeskops-ai-backend python -m app.scripts.evaluate_agent --output /docs/phase3_eval_agent.json
```

### Evaluation Reports
- **Phase 2 RAG-only evaluation:** [docs/phase2_evaluation_report.md](docs/phase2_evaluation_report.md) (`12/12` live Groq, `12/12` extractive-only)
- **Phase 3 end-to-end agent evaluation:** [docs/phase3_evaluation_report.md](docs/phase3_evaluation_report.md) *(raw JSON: [docs/phase3_eval_agent.json](docs/phase3_eval_agent.json))*

---

## Known Limitations

- **Demo identity only:** `DEMO_EMPLOYEE_ID=E102` is a fixed server-controlled principal — **not** enterprise authentication, SSO, or production RBAC.
- **Database role:** MCP tools and migrations currently share the `helpdeskops_app` role; split least-privilege PostgreSQL roles are recommended for production deployments.
- **Pattern-based guardrails & PII redaction:** Defense-in-depth regex checks cannot detect every possible PII format or adversarial attack.
- **Grounding scope:** `citation_and_token_validation` verifies source IDs and extracted numeric/date/currency/policy-ID tokens — not full semantic entailment or guaranteed hallucination-free prose.
- **Voice & full UI redesign:** Deferred to Phase 4.

---

## Development Roadmap

1. **Phase 1 — Application foundation and infrastructure** *(Completed)*
2. **Phase 2 — RAG and policy knowledge engine** *(Completed)*
3. **Phase 3 — LangGraph, MCP, employee services and guardrails** *(Completed)*
4. **Phase 4 — Voice interaction and professional frontend** *(Planned)*
5. **Phase 5 — End-to-end testing, documentation and deployment** *(Planned)*

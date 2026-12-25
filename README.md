# HelpDeskOps AI — Intelligent Enterprise HR & IT Service Desk Platform

Production-oriented enterprise AI service desk platform designed to automate employee HR and IT support using agentic AI, RAG, MCP integrations, PostgreSQL, Qdrant, voice interfaces, security guardrails, and ticket workflows.

> **Current Status:** **Phase 2 — Intelligent RAG & Policy Knowledge Engine** implemented.  
> *(Development milestone — not yet enterprise-certified or production-hardened; full auth/RBAC, LangGraph agents, MCP tools, voice UI, and final workspace redesign are deferred to Phases 3–5.)*

---

## Architecture (Phase 2)

```text
Host (localhost / 127.0.0.1 only)
├── http://127.0.0.1:3000  ──►  frontend (React + TypeScript + Vite + Tailwind CSS via Nginx)
│                                 └── proxies /health/ and /api/ to backend
└── http://127.0.0.1:8000  ──►  backend  (Python 3.12 + FastAPI + FastEmbed + Groq SDK)
                                  ├── PostgreSQL 16 (postgres:5432, internal only, persistent volume)
                                  ├── Qdrant v1.13.6 (qdrant:6333, internal only, persistent volume)
                                  ├── FastEmbed cache volume (/app/.cache/fastembed)
                                  ├── Policies read-only mount (./data/policies → /app/data/policies:ro)
                                  └── Outbound HTTPS → Groq Cloud API (optional grounded generation)
```

See [docs/architecture.md](docs/architecture.md) for Mermaid diagrams covering both container topology and the end-to-end RAG ingestion/query pipeline.

---

## Knowledge Base & RAG Configuration

- **Corpus:** 20 fictional demonstration Markdown policies for *Northstar Systems Inc.* (`10` HR under `data/policies/hr/`, `10` IT under `data/policies/it/`), indexed into **96 section-aware chunks**.
- **Document metadata:** YAML frontmatter (`document_id`, `title`, `department`, `category`, `version`, `effective_date`, `owner`, `status`) + normalized body + SHA-256 content hash.
- **Chunking:** Character-based (`RAG_CHUNK_SIZE=900`, `RAG_CHUNK_OVERLAP=150`), preserving `##`/`###` headings and keeping short sections intact. Deterministic UUIDv5 chunk IDs ensure idempotent re-ingestion.
- **Embedding model:** Local `FastEmbed` using **`BAAI/bge-small-en-v1.5`** (**384 dimensions**, cosine distance), cached in persistent Docker volume `helpdeskops_fastembed_cache`. First run requires outbound internet access to download model files (~67 MB).
- **Qdrant collection:** `helpdeskops_policies` (payload indexes on `document_id`, `department`, `category`, `version`, `doc_content_hash`, `embedding_model`). Collection dimension/distance mismatches fail safely without wiping populated data.
- **Groq LLM & fallback:** Uses `GROQ_API_KEY` and `GROQ_LLM_MODEL` with strict JSON output, low temperature (`0.1`), bounded tokens (`450`), timeouts, and transient-error retries. When Groq is unreachable, rate-limited, or returns ungrounded claims, the engine returns an explicitly labelled **extractive fallback** (with topic-overlap abstention guarding against out-of-scope cosine false positives).

> **Model configuration:** Default `GROQ_LLM_MODEL` is set to **`openai/gpt-oss-120b`**, which was verified live on the configured Groq account (`whisper-large-v3-turbo` is also available for Phase 4). `llama-3.3-70b-versatile` was unavailable on this account during verification.

---

## Repository Structure

```text
helpdeskops-ai/
├── .env.example              # Non-sensitive config template & Phase 2 RAG defaults
├── .gitattributes            # Cross-platform LF line endings
├── .gitignore                # Secret, cache, dependency, and build exclusions
├── docker-compose.yml        # 4-service stack + persistent volumes (incl. FastEmbed cache)
├── data/policies/
│   ├── hr/                   # 10 fictional HR Markdown policies
│   └── it/                   # 10 fictional IT Markdown policies
├── backend/
│   ├── app/
│   │   ├── rag/              # loader, parser, chunker, embeddings, qdrant_store,
│   │   │                     # ingestion, retrieval, citation_validator, answer_generator
│   │   ├── services/         # health_service, groq_service, knowledge_service
│   │   ├── schemas/          # health & knowledge Pydantic models
│   │   ├── api/routes/       # health, info, knowledge endpoints
│   │   └── scripts/          # ingest_policies & evaluate_rag CLIs
│   ├── Dockerfile
│   └── requirements*.txt
├── frontend/                 # React 19, TypeScript, Vite 6, Tailwind CSS v4 + Nginx
├── database/init/            # PostgreSQL bootstrap SQL
├── tests/backend/            # unit, live integration & 12-case eval dataset
└── docs/architecture.md
```

---

## Quick Start (PowerShell)

```powershell
# 1. Start (or rebuild backend after Phase 2 changes without touching DB volumes)
docker compose config --quiet
docker compose up --build -d --no-deps backend

# 2. Check container health
docker compose ps

# 3. Validate policies without writing (dry-run)
docker exec helpdeskops-backend python -m app.scripts.ingest_policies --dry-run

# 4. Ingest all HR & IT policy documents into Qdrant (idempotent)
docker exec helpdeskops-backend python -m app.scripts.ingest_policies
```

> Note: Never run `docker compose down -v` unless you intentionally want to wipe PostgreSQL, Qdrant, and cached FastEmbed volumes.

---

## API Endpoints

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/health/live` | FastAPI process liveness (`200 OK`) |
| `GET` | `/health/ready` | Live PostgreSQL + Qdrant connectivity (`200` / `503`) |
| `GET` | `/api/v1/info` | Runtime metadata and active/planned modules |
| `POST` | `/api/v1/knowledge/search` | Filtered semantic policy search (raw cosine similarity) |
| `POST` | `/api/v1/knowledge/ask` | Grounded policy Q&A with citations, abstention & fallback |
| `GET` | `/api/v1/knowledge/documents` | Paginated indexed document list (`department`, `category`) |
| `GET` | `/api/v1/knowledge/stats` | Real Qdrant collection, model, and document/chunk counts |

Interactive OpenAPI documentation: http://127.0.0.1:8000/docs

---

## Configuration Variables

See [.env.example](.env.example) for the complete template. Key Phase 2 settings:

- `QDRANT_COLLECTION_NAME` (`helpdeskops_policies`)
- `QDRANT_TIMEOUT_SECONDS` (`10.0`)
- `EMBEDDING_MODEL` (`BAAI/bge-small-en-v1.5`)
- `FASTEMBED_CACHE_PATH` (`/app/.cache/fastembed`)
- `RAG_POLICIES_DIR` (`/app/data/policies`)
- `RAG_CHUNK_SIZE` (`900` chars) / `RAG_CHUNK_OVERLAP` (`150` chars)
- `RAG_TOP_K` (`5`) / `RAG_MIN_RELEVANCE_SCORE` (`0.62`)
- `GROQ_API_KEY`, `GROQ_LLM_MODEL`, `GROQ_WHISPER_MODEL`
- `GROQ_TIMEOUT_SECONDS` (`15.0`), `GROQ_MAX_TOKENS` (`450`), `GROQ_TEMPERATURE` (`0.1`), `GROQ_MAX_RETRIES` (`2`)

---

## Testing & Evaluation Commands (PowerShell)

```powershell
# Run all unit + live integration tests in an ephemeral container (isolated test collection)
docker run --rm -u root --network helpdeskops_internal `
  -e PYTHONPATH=/app -e QDRANT_URL=http://qdrant:6333 `
  -e QDRANT_COLLECTION_NAME=helpdeskops_policies `
  -e EMBEDDING_MODEL=BAAI/bge-small-en-v1.5 `
  -e FASTEMBED_CACHE_PATH=/app/.cache/fastembed `
  -e RAG_POLICIES_DIR=/app/data/policies `
  -v "${PWD}/data/policies:/app/data/policies:ro" `
  -v "${PWD}/tests:/tests:ro" `
  -v "${PWD}/backend/requirements-dev.txt:/tmp/requirements-dev.txt:ro" `
  -v "helpdeskops_fastembed_cache:/app/.cache/fastembed" `
  helpdeskops-ai-backend sh -c "pip install --no-cache-dir -q -r /tmp/requirements-dev.txt && pytest -c /dev/null -o asyncio_mode=auto -o asyncio_default_fixture_loop_scope=function -o cache_dir=/tmp/.pytest_cache /tests/backend -v"

# Run the 12-case RAG evaluation dataset (extractive mode or with --env-file .env)
docker run --rm --network helpdeskops_internal --env-file .env `
  -e QDRANT_URL=http://qdrant:6333 `
  -e QDRANT_COLLECTION_NAME=helpdeskops_policies `
  -e EMBEDDING_MODEL=BAAI/bge-small-en-v1.5 `
  -e FASTEMBED_CACHE_PATH=/app/.cache/fastembed `
  -e GROQ_LLM_MODEL=openai/gpt-oss-120b `
  -v "${PWD}/data/policies:/app/data/policies:ro" `
  -v "${PWD}/tests:/tests:ro" `
  -v "helpdeskops_fastembed_cache:/app/.cache/fastembed" `
  helpdeskops-ai-backend python -m app.scripts.evaluate_rag
```

### Verified Phase 2 Results
- **Pytest:** `28 passed, 1 warning in 16.94s` (`6` Phase 1 health/info + `18` RAG unit + `4` live Qdrant/FastEmbed integration tests).
- **12-case evaluation (live Groq `openai/gpt-oss-120b`):** `12/12` passed — `retrieval_hit_rate_at_k=1.0`, `citation_correctness_rate=1.0`, `abstention_accuracy=1.0`, `adversarial_passed=2/2` *(with automatic retry + extractive fallback verified during transient `RateLimitError`)*.
- **12-case evaluation (extractive-only fallback):** `11/12` passed — `retrieval_hit_rate_at_k=1.0`, `abstention_accuracy=1.0`, `adversarial_passed=2/2` *(paraphrased case `E06` conservatively abstained due to low lexical overlap in non-LLM mode)*.

---

## Grounding & Verification Terminology

Every `/api/v1/knowledge/ask` response includes both `grounding_verified` and `grounding_check_scope`:
- **`citation_and_token_validation`** *(Groq LLM answers)*: Confirms that cited source IDs (`S1`, `S2`, ...) belong to actually retrieved chunks and that extracted numeric, date, percentage, currency, and policy-ID tokens appear in the cited excerpts. **This is not full semantic entailment and does not guarantee hallucination-free prose.**
- **`extractive_quote`** *(Extractive fallback)*: Direct excerpt quotes from retrieved policy chunks without LLM paraphrasing.
- **`abstention_no_claims`** *(Insufficient evidence)*: Standard abstention message making no policy claims.

## Known Limitations

- `llama-3.3-70b-versatile` in `.env` is currently unavailable on the connected Groq account; recommend updating `GROQ_LLM_MODEL` to `openai/gpt-oss-120b` (or `openai/gpt-oss-20b` / `qwen/qwen3.8-27b`).
- Knowledge endpoints currently have no authentication/RBAC (planned for Phase 3).
- Citation grounding checks verify source IDs and numeric/date/policy-ID tokens, not full semantic entailment.
- No frontend knowledge query UI redesign yet (Phase 4).

---

## Development Roadmap

1. **Phase 1 — Application foundation and infrastructure** *(Completed)*
2. **Phase 2 — RAG and policy knowledge engine** *(Completed)*
3. **Phase 3 — LangGraph, MCP, employee services and guardrails** *(Planned)*
4. **Phase 4 — Voice interaction and professional frontend** *(Planned)*
5. **Phase 5 — End-to-end testing, documentation and deployment** *(Planned)*

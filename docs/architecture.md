# HelpDeskOps AI — Architecture

## Overview

HelpDeskOps AI is an enterprise HR & IT service desk platform built in iterative phases:
- **Phase 1 (Complete):** Container foundation, FastAPI backend, React/TypeScript/Tailwind frontend served via Nginx, PostgreSQL 16, Qdrant v1.13.6, internal network isolation, localhost-only bindings, and live health probes.
- **Phase 2 (Active):** Modular, source-grounded Retrieval-Augmented Generation (RAG) & Policy Knowledge Engine backed by 20 fictional corporate HR/IT Markdown policies, FastEmbed local semantic embeddings, Qdrant vector storage, Groq LLM integration with explicit extractive fallback, and citation/claim validation.

## Container & Network Topology

```mermaid
flowchart LR
    Host["Host Machine (127.0.0.1 only)"]
    FE["frontend<br/>Nginx 1.27 Alpine<br/>127.0.0.1:3000 → :80"]
    BE["backend<br/>FastAPI / Python 3.12-slim<br/>127.0.0.1:8000 → :8000"]
    PG["postgres<br/>PostgreSQL 16 Alpine<br/>internal :5432"]
    QD["qdrant<br/>Qdrant v1.13.6<br/>internal :6333"]
    VOL_M["helpdeskops_fastembed_cache<br/>/app/.cache/fastembed"]
    POL["data/policies (ro mount)<br/>/app/data/policies"]
    GROQ["Groq Cloud API<br/>(outbound HTTPS)"]

    Host --> FE
    Host --> BE
    FE -->|"/health/ & /api/ proxy"| BE
    BE -->|"psycopg (SELECT 1)"| PG
    BE -->|"qdrant-client (HTTP /readyz, query_points)"| QD
    BE --- VOL_M
    POL --> BE
    BE -.->|"Optional grounded generation"| GROQ
```

## Phase 2 End-to-End RAG Workflow

```mermaid
flowchart LR
    subgraph Ingestion["Offline CLI Ingestion (python -m app.scripts.ingest_policies)"]
        P["data/policies/{hr,it}/*.md"] --> L["Document Loader<br/>(safe discovery, UTF-8)"]
        L --> M["Metadata Parser<br/>(YAML frontmatter + SHA-256)"]
        M --> C["Section-Aware Chunker<br/>(900 chars / 150 overlap, UUIDv5)"]
        C --> D{"Unchanged in Qdrant?"}
        D -- "Yes" --> SK["Skip (idempotent)"]
        D -- "No" --> E1["FastEmbed<br/>BAAI/bge-small-en-v1.5 (384-dim)"]
        E1 --> U["Upsert to Qdrant<br/>+ delete stale chunks"]
    end

    subgraph Query["Online Knowledge Engine API (/api/v1/knowledge/*)"]
        Q_IN["Employee Query"] --> N["Query Normalizer<br/>+ Injection Check"]
        N --> E2["FastEmbed Query Vector<br/>(asyncio.to_thread)"]
        E2 --> S["Qdrant Cosine Search<br/>+ filters + dedup + threshold (0.62)"]
        S --> G{"Sufficient Evidence?"}
        G -- "No" --> AB["Honest Abstention"]
        G -- "Yes" --> LLM["Groq AsyncGroq<br/>(strict JSON, low temp)"]
        LLM --> CV["Citation & Factual-Token Validator<br/>(source IDs + numbers/dates/IDs;<br/>not full semantic entailment)"]
        CV -- "Validated" --> OUT["Citation-Validated Answer<br/>+ Excerpts + Scope Label"]
        CV -- "Unavailable / Failed" --> EX["Labelled Extractive Answer<br/>(topic-overlap guarded)"]
        EX --> OUT
    end
```

## Boundaries & Security Controls

| Layer | Control |
| --- | --- |
| Host binding | Published ports bind strictly to `127.0.0.1` (never `0.0.0.0`). |
| Database isolation | PostgreSQL and Qdrant have no published host ports and communicate only over `helpdeskops_internal`. |
| Container privilege | Backend runs as non-root `appuser` with writable FastEmbed cache volume and read-only policy mount. |
| No public upload/index API | Policy ingestion is restricted to the local CLI (`python -m app.scripts.ingest_policies`). |
| Collection safety | Existing Qdrant collections are validated for vector dimension (384) and distance (`Cosine`); mismatches raise `CollectionConfigMismatchError` instead of wiping data. |
| Prompt-injection defenses | User queries and retrieved policy chunks are wrapped in XML delimiters as untrusted data; instruction-override queries bypass the LLM and poisoned chunks are filtered out. |
| Grounding verification | `citation_validator.py` performs **citation-ID and extracted factual-token validation** (numbers, dates, currency, percentages, policy IDs) against cited excerpts. This is **not** full semantic entailment and does not guarantee hallucination-free prose; unvalidated responses fall back to labelled extractive quotes. |
| Secrets management | `.env` is excluded from Git and Docker builds; API keys and DSNs are never logged or sent to the LLM. |

## Chunking & Similarity Notes

- **Chunk size unit:** Unicode **characters** (`RAG_CHUNK_SIZE=900`, `RAG_CHUNK_OVERLAP=150`), keeping short policy sections whole while fitting well inside the 512-token window of `BAAI/bge-small-en-v1.5`.
- **Contextual embeddings:** Embedded text prepends `Department | Policy (ID) | Section` so paraphrased questions retrieve the right section cleanly.
- **Similarity score caveat:** Qdrant scores returned by `/search` and `/ask` are raw **cosine similarity** values, *not* calibrated probabilities or confidence percentages.
- **Default threshold (`0.62`):** Calibrated against the 20-policy corpus (`0.81–0.88` direct queries, `0.68–0.76` paraphrased queries). In non-LLM extractive fallback mode, an additional topic-overlap guard abstains on borderline out-of-scope matches (`0.70–0.71` cosine baseline).

## Health Check Semantics

- **`GET /health/live`**: Returns `200 OK` if the ASGI process responds.
- **`GET /health/ready`**: Concurrently verifies PostgreSQL (`SELECT 1`) and Qdrant (`GET /readyz`). Returns `200 OK` when both pass, `503 Service Unavailable` otherwise.
- **`GET /api/v1/knowledge/stats`**: Live knowledge base availability and collection counts directly from Qdrant.

## Deferred to Later Phases

- **Phase 3:** LangGraph agentic orchestration, official Python MCP SDK servers, employee/ticket PostgreSQL domain tables, authentication/RBAC, comprehensive guardrails.
- **Phase 4:** Groq Whisper STT (`whisper-large-v3-turbo`) voice interface and full interactive frontend workspace.
- **Phase 5:** End-to-end automated testing, CI/CD, security auditing, and production deployment hardening.

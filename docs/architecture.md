# HelpDeskOps AI — Phase 1 Architecture

## Overview

Phase 1 establishes a minimal, secure, reproducible container foundation for the platform with strict separation between public localhost entrypoints and internal data services.

## Network & Service Topology

```mermaid
flowchart LR
    Host["Host Machine (127.0.0.1 only)"]
    FE["frontend<br/>Nginx 1.27 Alpine<br/>127.0.0.1:3000 → :80"]
    BE["backend<br/>FastAPI / Python 3.12-slim<br/>127.0.0.1:8000 → :8000"]
    PG["postgres<br/>PostgreSQL 16 Alpine<br/>internal :5432"]
    QD["qdrant<br/>Qdrant v1.13.6<br/>internal :6333"]

    Host --> FE
    Host --> BE
    FE -->|"/health/ & /api/ proxy"| BE
    BE -->|"psycopg AsyncConnection (SELECT 1)"| PG
    BE -->|"httpx AsyncClient (GET /readyz)"| QD
```

## Boundaries & Security Controls

| Layer | Control |
| --- | --- |
| Host binding | Published ports bind strictly to `127.0.0.1` (never `0.0.0.0`). |
| Database isolation | PostgreSQL and Qdrant have no published host ports and communicate only over `helpdeskops_internal`. |
| Container privilege | Backend runs as non-root `appuser`. |
| Secrets management | `.env` is excluded from Git and Docker build contexts; `.env.example` contains placeholders only. |
| Dependency checks | Readiness errors are sanitized so DSNs, credentials, or stack traces are never returned to callers. |
| Reverse proxy | Nginx serves static assets with standard security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`) and proxies API/health calls to `backend:8000`. |

## Health Check Semantics

- **`GET /health/live`**: Returns `200 OK` if the ASGI server handles the request. Used as the container liveness probe so transient downstream outages do not cause unnecessary restart loops.
- **`GET /health/ready`**: Concurrently verifies PostgreSQL (`SELECT 1`) and Qdrant (`GET /readyz`) with a configurable timeout (`HEALTHCHECK_TIMEOUT_SECONDS`). Returns:
  - `200 OK` (`status: "ready"`) when all required dependencies pass.
  - `503 Service Unavailable` (`status: "degraded"`) when any required dependency fails.
- **`GET /nginx-health`**: Internal lightweight endpoint on the frontend container returning `200 ok`.

## Deferred to Later Phases

- **Phase 2:** Document parsing, FastEmbed embeddings, Qdrant collections, hybrid/policy RAG retrieval.
- **Phase 3:** LangGraph state machines, Groq LLM integration, official Python MCP SDK servers, employee/ticket tables, RBAC & security guardrails.
- **Phase 4:** Groq Whisper STT voice interface, interactive service desk UI workflows.
- **Phase 5:** End-to-end automated testing, CI/CD, production hardening, and deployment docs.

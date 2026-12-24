# HelpDeskOps AI — Intelligent Enterprise HR & IT Service Desk Platform

Production-oriented enterprise AI service desk platform designed to automate employee HR and IT support using agentic AI, RAG, MCP integrations, PostgreSQL, Qdrant, voice interfaces, security guardrails, and ticket workflows.

> **Current Status:** **Phase 1 — Application Foundation & Infrastructure** only.  
> RAG/policy ingestion, LangGraph orchestration, MCP servers, Groq LLM/Whisper voice, and ticket domain workflows are intentionally deferred to Phases 2–5.

---

## Architecture (Phase 1)

```text
Host (localhost / 127.0.0.1 only)
├── http://127.0.0.1:3000  ──►  frontend (React + TypeScript + Vite + Tailwind CSS served by Nginx)
│                                 └── proxies /health/ and /api/ to backend over internal Docker network
└── http://127.0.0.1:8000  ──►  backend  (Python 3.12 + FastAPI + Pydantic Settings)
                                  ├── PostgreSQL 16 (postgres:5432, internal network only, persistent volume)
                                  └── Qdrant v1.13.6 (qdrant:6333, internal network only, persistent volume)
```

See [docs/architecture.md](docs/architecture.md) for the network boundary diagram and phase roadmap.

### Key Design Choices
- **Minimal localhost exposure:** Only `frontend` (`127.0.0.1:3000`) and `backend` (`127.0.0.1:8000`) publish ports to the host. PostgreSQL and Qdrant are reachable strictly inside the `helpdeskops_internal` Docker bridge network.
- **Persistent storage:** Named Docker volumes `helpdeskops_postgres_data` and `helpdeskops_qdrant_data` preserve database and vector store state across restarts.
- **Real health semantics:**
  - `GET /health/live` verifies the FastAPI process is responsive (`200 OK`, no DB dependency).
  - `GET /health/ready` runs live checks against **PostgreSQL** (`SELECT 1`) and **Qdrant** (`GET /readyz`) in parallel and returns `200 OK` only when both succeed, or `503 Service Unavailable` with sanitized per-service status if either is down.
- **Environment-driven config:** No secrets are hardcoded in source code or baked into Docker images.

---

## Repository Structure

```text
helpdeskops-ai/
├── .env.example             # Environment & future credential placeholders
├── .gitignore               # Secret, dependency, cache, and build exclusions
├── .dockerignore            # Root Docker build exclusions
├── docker-compose.yml       # 4-service stack, internal network, persistent volumes
├── frontend/                # React 19, TypeScript, Vite 6, Tailwind CSS v4 + Nginx Dockerfile
├── backend/                 # Python 3.12, FastAPI, Pydantic Settings + Dockerfile
├── database/init/           # Idempotent PostgreSQL bootstrap SQL scripts
├── data/                    # Reserved for Phase 2 policy corpus
├── tests/backend/           # Pytest suite for backend health & info endpoints
└── docs/                    # Architecture notes
```

---

## Prerequisites

- Windows with PowerShell
- Docker Desktop (with Docker Compose v2+) running
- Git
- *(Optional for local non-Docker development)* Python 3.11+ / 3.12+ and Node.js 22+ / 24+

---

## Quick Start (Docker Compose)

From PowerShell inside the repository root:

```powershell
# 1. Create your local environment file (gitignored)
Copy-Item .env.example .env

# 2. Edit .env and replace POSTGRES_PASSWORD with a strong local password

# 3. Build and start all four services
docker compose up --build -d

# 4. Inspect container status and health checks
docker compose ps
```

### Access URLs

| Service | URL | Notes |
| --- | --- | --- |
| Frontend UI | http://127.0.0.1:3000 | HelpDeskOps AI foundation + live backend connectivity check |
| Backend API Docs | http://127.0.0.1:8000/docs | FastAPI OpenAPI / Swagger UI |
| Liveness Check | http://127.0.0.1:8000/health/live | Process health (`200 OK`) |
| Readiness Check | http://127.0.0.1:8000/health/ready | Live PostgreSQL + Qdrant checks (`200` or `503`) |
| Runtime Info | http://127.0.0.1:8000/api/v1/info | Non-sensitive app name, version, phase, environment |

PostgreSQL (`5432`) and Qdrant (`6333`) are intentionally **not** exposed on localhost.

### Stopping & Logs

```powershell
# View logs
docker compose logs -f

# Stop services (preserves persistent volumes)
docker compose down

# Stop services and delete volumes (destructive!)
# docker compose down -v
```

---

## Running Backend Tests Locally

Install backend and dev dependencies in a virtual environment (without modifying system Python), or run tests directly inside a temporary container:

```powershell
# Option A: Local venv
python -m venv backend\.venv
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt -r backend\requirements-dev.txt
backend\.venv\Scripts\pytest.exe -c backend\pyproject.toml tests\backend -v
```

---

## Development Roadmap

1. **Phase 1 — Application foundation and infrastructure** *(Active)*
2. **Phase 2 — RAG and policy knowledge engine** *(Planned)*
3. **Phase 3 — LangGraph, MCP, employee services and guardrails** *(Planned)*
4. **Phase 4 — Voice interaction and professional frontend** *(Planned)*
5. **Phase 5 — End-to-end testing, documentation and deployment** *(Planned)*

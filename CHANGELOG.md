# Changelog

All notable changes to **HelpDeskOps AI** are documented in this file.
Project version matches `APP_VERSION` (`0.1.0`) in `.env.example`, `backend/app/core/config.py`, and `frontend/package.json`.

> **Note:** No Git tag or public license has been created automatically. HelpDeskOps AI is currently a local synthetic-data demonstration release candidate (`v0.1.0`).

## [0.1.0] — Release Candidate (Phases 1–6)

### Phase 6 — Release Engineering, Documentation & Demo Preparation
- Completed full tracked-file and 5-commit Git history secret audit (zero active credentials found; synthetic redaction-test fixture documented; external DB password rotation recommended prior to external deployment).
- Rewrote [README.md](README.md) with architecture/workflow Mermaid diagrams, MCP tool catalog, knowledge engine summary, voice architecture, API endpoint reference, full 10-question Phase 3 captured evaluation table, honest verification categories, security limitations, and roadmap.
- Updated [docs/architecture.md](docs/architecture.md) to reflect final frontend state ownership, `sessionStorage` privacy controls, Web Audio waveform, and deterministic routing updates.
- Added [docs/demo_guide.md](docs/demo_guide.md) (4 min 30 s Loom script + fallback plan), [docs/portfolio_description.md](docs/portfolio_description.md), [docs/application_draft.md](docs/application_draft.md), and [docs/release_verification_report.md](docs/release_verification_report.md).
- Added offline GitHub Actions CI workflow (`.github/workflows/ci.yml`) for frontend `npm ci`/build and offline backend unit tests *(not yet executed remotely)*.
- Extended `.gitignore` to exclude accidental local audio recordings (`*.webm`, `*.wav`, `*.mp3`, `*.m4a`, `*.ogg`, `*.flac`) and database dump files (`*.dump`, `*.bak`).
- Prepared `docs/screenshots/` placeholder directory without broken image links.

### Phase 5 — Premium UI/UX, Motion Design, Chat Persistence & Intent Routing (`9107033`)
- Redesigned all 8 pages and application shell with light/dark CSS tokens, collapsible desktop sidebar, mobile drawer, Motion for React (`motion`), and Recharts (`recharts`) real-aggregate Overview charts.
- Added live Web Audio API `<canvas>` recording waveform attached to the existing `MediaRecorder` stream (no second microphone request) and symbolic TTS speaking indicator.
- Added global reduced-motion support and an in-app **Reduce interface motion** toggle in Settings.
- Moved AI Assistant conversation state to app-level `useAssistantChat` hook with bounded tab-scoped `sessionStorage` persistence (`helpdeskops_demo_chat_v1`), conservative client-side pattern redaction, stale-response generation guards, and single-turn backend parity.
- Upgraded `SafeMarkdownText` with semantic Markdown table rendering and readable line-break fallback for flattened pipe-delimited `extractive_fallback` text (zero `dangerouslySetInnerHTML`).
- Improved deterministic intent routing in `backend/app/agent/router.py` and bounded ticket-list display filtering in `backend/app/agent/graph.py` for natural spoken paraphrases (`"List my active support ticket"`, `"How many leaves do I have remaining?"`, `"Which tickets are still in progress?"`, etc.).
- Fixed `limit=50` → `limit=20` bug on Overview and Support Tickets fetches; labeled ticket metrics honestly as loaded subsets.
- Added 4 regression tests (`48` total passing backend tests) and `docs/design_system.md` / `docs/phase5_ui_verification_report.md`.

### Phase 4 — Voice AI & Enterprise Frontend (`d8733f0`)
- Added `POST /api/v1/agent/voice` with MIME + magic-byte validation (`<= 8 MB`, `<= 30 s` client limit, in-memory processing only) and Groq Whisper STT (`whisper-large-v3-turbo`) reusing the identical `AgentService.run()` workflow.
- Added browser Web Speech `SpeechSynthesis` playback controls (Play/Pause/Stop/Resume, voice selection, speech rate).
- Built the 8-page React 19 / TypeScript / Vite 6 / Tailwind CSS v4 frontend served through Nginx.
- Documented 5 manually completed browser microphone & TTS verification scenarios in `docs/phase4_voice_evaluation_report.md`.

### Phase 3 — LangGraph, MCP, PostgreSQL & Security Guardrails (`b88fb7b`)
- Added idempotent versioned PostgreSQL migrations (`002_domain_schema.sql`, `003_seed_demo_data.sql`) for `employees`, `leave_balances`, `support_tickets`, `agent_runs`, and `tool_executions`, seeded with synthetic employees (`E101`–`E105`; `E102` default principal with `8.0` remaining annual leave days).
- Integrated the official Python MCP SDK (`mcp==1.9.4`) over stdio exposing 5 employee-scoped parameterized SQL tools (`get_employee_profile`, `get_leave_balance`, `create_ticket`, `get_ticket_status`, `list_my_tickets`).
- Implemented LangGraph `StateGraph` orchestration with 9 conditional routes, deterministic input/output security guardrails, PII redaction, and sanitized PostgreSQL execution audit logs.
- Recorded 10/10 passing end-to-end agent evaluation results (`docs/phase3_eval_agent.json`).

### Phase 2 — Semantic RAG & Policy Knowledge Engine (`7bb8f9a`)
- Authored 20 fictional corporate policy documents (`10` HR, `10` IT) under `data/policies/`.
- Implemented idempotent CLI ingestion pipeline, section-aware chunking (`900` chars / `150` overlap), `FastEmbed BAAI/bge-small-en-v1.5` (`384`-dim) embeddings, and Qdrant vector storage (`96` chunks).
- Integrated Groq LLM (`openai/gpt-oss-120b`) with citation/factual-token validation, honest abstention, and explicit extractive fallback.
- Recorded 12/12 live Groq and 12/12 extractive-only RAG evaluation snapshots (`docs/phase2_eval_*.json`).

### Phase 1 — Application Foundation & Docker Infrastructure (`6f07157`)
- Initialized modular FastAPI backend, React/TypeScript/Vite/Tailwind frontend, Nginx reverse proxy, PostgreSQL 16, and Qdrant v1.13.6 via Docker Compose with internal database networking and persistent volumes.
- Implemented `/health/live`, `/health/ready`, and `/api/v1/info` endpoints with live dependency checks.

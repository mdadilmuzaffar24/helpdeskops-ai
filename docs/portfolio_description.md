# HelpDeskOps AI — Portfolio & Resume Documentation

## A. Short Product Description (54 words)

HelpDeskOps AI is a voice-enabled HR and IT service desk platform combining LangGraph orchestration, Qdrant semantic RAG, genuine stdio MCP integrations over PostgreSQL, Groq Whisper speech-to-text, deterministic security guardrails, and an 8-page React/TypeScript workspace. Designed for local synthetic-data demonstration, it answers cited policy questions, retrieves employee-scoped data, logs tickets, and blocks unauthorized prompts.

---

## B. Detailed Portfolio Case Study

### Problem
Enterprise employees frequently navigate fragmented HR/IT documentation and manual ticket queues for routine questions (leave policy vs. personal balance, password resets, VPN issues). Naïve LLM wrappers either hallucinate rules, leak cross-employee data, or bypass operational authorization.

### Approach
Build a production-oriented, locally reproducible service desk platform that cleanly separates **unstructured policy knowledge (RAG)**, **structured employee-scoped operations (MCP + PostgreSQL)**, **voice transcription (Groq Whisper)**, and **security enforcement (deterministic guardrails + redaction)** under a single LangGraph workflow.

### Architecture
- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS v4, Motion, Recharts, Nginx reverse proxy.
- **Backend:** Python 3.12, FastAPI, Pydantic, LangGraph `StateGraph` (`9` conditional routes).
- **Knowledge Layer:** `20` fictional HR/IT policies (`96` chunks), `FastEmbed BAAI/bge-small-en-v1.5` (`384`-dim), Qdrant v1.13.6, Groq `openai/gpt-oss-120b` with citation/token validation and explicit extractive fallback.
- **Tooling & Data:** Official Python MCP SDK (`mcp==1.9.4`) over stdio exposing `5` parameterized SQL tools backed by PostgreSQL 16 (isolated on an internal Docker network).
- **Voice:** Browser `MediaRecorder` + live Web Audio API `<canvas>` waveform → `POST /api/v1/agent/voice` (MIME + magic-byte validation, `<= 8 MB`, in-memory) → Groq Whisper (`whisper-large-v3-turbo`) → identical `AgentService.run()` workflow → browser Web Speech `SpeechSynthesis`.

### Core Technical Decisions
1. **Genuine MCP over stdio:** Real session initialization, tool discovery, and allowlisted invocation — subprocess receives PostgreSQL parameters only (never `GROQ_API_KEY`).
2. **Deterministic routing for high-risk actions:** Tool selection and principal scoping never rely solely on unconstrained LLM output.
3. **Single workflow for text & voice:** Spoken transcripts enter the exact same LangGraph graph and guardrails as typed text so voice never becomes a weaker bypass path.
4. **Honest fallback & abstention:** Missing policy evidence abstains; LLM failures trigger labeled `extractive_fallback`; ticket lists honestly disclose the `limit=20` bound.
5. **Privacy-conscious chat persistence:** App-level React state persisted temporarily in tab-scoped `sessionStorage` with conservative client-side pattern redaction, keeping backend processing strictly single-turn.

### Testing & Verified Results
- `48` passing automated backend Pytest tests (unit, live PostgreSQL/Qdrant/MCP integration, mocked-STT voice tests).
- `10/10` recorded Phase 3 end-to-end agent evaluation cases (`docs/phase3_eval_agent.json`).
- `12/12` live Groq and `12/12` extractive-only recorded Phase 2 RAG evaluation cases (`docs/phase2_evaluation_report.md`).
- `15/15` verified live API routing & guardrail regression checks after fixing natural-language voice paraphrases.
- Reproducible 4-service Docker Compose stack with internal-only database networking and persistent volumes.

### Known Limitations
- Fixed synthetic demonstration principal (`E102`) — not enterprise SSO/RBAC.
- Single PostgreSQL role (`helpdeskops_app`) shared by migrations and MCP.
- Pattern-based guardrails, PII redaction, and deterministic regex routing are defense-in-depth — not comprehensive DLP or universal NLU.
- `citation_and_token_validation` checks source IDs and extracted tokens, not full semantic entailment.
- Single-turn agent context and bounded `list_my_tickets` (`limit=20`).

---

## C. Resume-Ready Project Entry

**HelpDeskOps AI — Voice-Enabled Enterprise HR & IT Service Desk Platform**

*React, TypeScript, Tailwind CSS, FastAPI, LangGraph, MCP SDK, Qdrant, FastEmbed, PostgreSQL, Groq, Docker*

- Architected a 4-service Dockerized HR/IT service desk combining a 9-route LangGraph `StateGraph`, semantic RAG (`20` policies / `96` Qdrant chunks via `BAAI/bge-small-en-v1.5`), and a genuine stdio MCP server exposing `5` employee-scoped, parameterized PostgreSQL tools.
- Implemented shared text-and-voice security parity using Groq Whisper STT (`whisper-large-v3-turbo`), deterministic prompt-injection/cross-employee guardrails, PII redaction prior to ticket persistence, and explicit extractive fallback with citation/token validation.
- Built an 8-page responsive React workspace (Motion, Recharts, Web Audio `<canvas>` waveform, Web Speech TTS, bounded `sessionStorage` chat history) and verified reliability with `48` passing Pytest tests, `10/10` recorded end-to-end agent evaluations, and `15/15` live routing/guardrail checks.

---

## D. Interview Preparation Q&A

1. **Why LangGraph instead of a simple if/else function?**

   Explicit typed state, conditional edges across 9 routes, clean separation of guardrails/routing/RAG/MCP/output validation, and per-node execution trace capture designed for future expansion (retries, human-in-the-loop approvals, multi-step flows).
2. **Why MCP instead of calling PostgreSQL directly from FastAPI?**

   Decouples tool contracts, enforces real protocol initialization/discovery/allowlisting, isolates the subprocess from unrelated secrets (`GROQ_API_KEY`), and keeps database operations reusable across future agent hosts.
3. **How do you separate RAG policy questions from employee-specific queries?**

   Deterministic router checks explicit personal-balance/ticket signals vs. policy/entitlement exclusions (`entitled to`, `policy`, `accrue`, `rules`). `"annual leave entitlement"` → `policy_rag`; `"how many leaves remaining"` → `get_leave_balance` via MCP.
4. **What are the limits of your prompt-injection defenses?**

   Regex guardrails are defense-in-depth and cannot catch every adversarial paraphrase. Real safety comes from structural boundaries: server-controlled principal enforcement, parameterized SQL, tool allowlists, no arbitrary SQL/shell tools, and XML-delimited untrusted context.
5. **How does PII redaction work?**

   Field allowlists plus regex masking (emails, phone numbers, card/national-ID patterns, API keys) across answers, excerpts, tool summaries, ticket descriptions before DB insert, display transcripts, and client-side `sessionStorage`. Explicitly documented as not exhaustive DLP.
6. **How do you guarantee voice has the same security as text?**

   `POST /api/v1/agent/voice` validates audio bytes, transcribes in memory via Groq Whisper, and passes the raw transcript straight into the **same `AgentService.run()`** workflow — no separate voice router or weaker prompt path.
7. **How did you fix natural-language routing failures from voice testing?**

   Reproduced `"List my active support ticket"` and `"How many leaves do I have remaining?"` via the text endpoint to isolate the router from STT, generalized singular/plural/synonym regexes while preserving policy exclusions, added honest bounded-list filtering (`open` + `in_progress`), and locked coverage with 4 new unit/integration tests.
8. **Why store chat history in `sessionStorage` instead of PostgreSQL?**

   For a local synthetic demo, tab-scoped `sessionStorage` solves navigation/reload UX without adding server-side chat tables or retention risk. It strips unsafe tool keys, applies conservative client-side redaction, clears via **New conversation**, and never sends history to the LLM (single-turn preserved).
9. **How is database authorization enforced?**

   API schemas reject client-supplied `employee_id`; `DEMO_EMPLOYEE_ID=E102` is injected server-side in `AgentService`, checked by input guardrails, and re-checked inside every MCP tool (`WHERE employee_id = %s`). Limitation: single DB role today; production would add SSO/RBAC + PostgreSQL RLS.
10. **What happens when Groq fails or returns HTTP 400/429?**

    `GroqService` logs only safe status codes, retries transient 429/5xx/timeouts, and on failure `AnswerGenerator` switches cleanly to labeled `extractive_fallback` gated by synonym-aware topic overlap — never fabricating answers.
11. **How is the project tested?**

    Layered: offline unit tests (guardrails, PII, chunking, routing, mocked STT), live Docker integration tests (real PostgreSQL migrations, stdio MCP discovery/CRUD/idempotency, Qdrant semantics), recorded JSON evaluation snapshots (`docs/phase*_eval*.json`), and separately documented manual browser voice tests.
12. **What would you harden first for production deployment?**

    Enterprise SSO/RBAC, least-privilege DB roles + RLS, credential rotation, approved server-side persistence/audit retention, structured metrics/tracing/alerting, rate limiting, and expanded adversarial red-team evals.

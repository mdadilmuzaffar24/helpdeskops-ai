# Application Draft — "What interests you about working for this company?"

> **Before submitting:** Replace `<GITHUB_REPO_URL>` and `<LOOM_VIDEO_URL>` with your real published links, and tailor the opening/closing line slightly to the specific company's product.

---

I'm excited about the opportunity to build practical, reliable AI agents that solve real operational problems rather than stopping at chat demos. What drew me to your team is the focus on combining LLM reasoning with real workflows, data boundaries, and strong product polish.

As a concrete example of how I approach this, I recently built **HelpDeskOps AI** — a voice-enabled HR and IT service desk platform combining LangGraph orchestration, Qdrant semantic RAG (`20` fictional policies / `96` chunks), genuine stdio MCP tooling over PostgreSQL (`5` employee-scoped tools), Groq Whisper speech-to-text, deterministic security guardrails, PII redaction, and a responsive React/TypeScript workspace.

- **GitHub:** `<GITHUB_REPO_URL>`
- **Demo Video (< 5 min):** `<LOOM_VIDEO_URL>`

The hardest part of the project was maintaining reliable natural-language intent routing across both typed and spoken inputs without weakening authorization or tool boundaries. Real microphone testing uncovered valid paraphrases (like `"List my active support ticket"` and `"How many leaves do I have remaining?"`) that initially fell through to unsupported responses. Fixing that meant generalizing deterministic patterns carefully, distinguishing policy entitlement from live personal balances, enforcing bounded MCP ticket filtering honestly, and adding automated regression tests (`48` passing backend tests, `15/15` live routing/guardrail checks).

If I were taking HelpDeskOps AI into production, my next priorities would be replacing the fixed synthetic demo principal with enterprise SSO and RBAC, adding least-privilege database roles with row-level security, introducing approved multi-turn memory, and expanding adversarial evaluations. I'd love to bring that same end-to-end engineering mindset and attention to reliability to your team.

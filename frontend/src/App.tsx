import { Layers } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

import { Header } from "./components/Header";
import { SystemStatusPanel } from "./components/SystemStatusPanel";
import { type ConnectivitySnapshot, fetchConnectivitySnapshot } from "./lib/api";

const ROADMAP_PHASES = [
  {
    phase: "Phase 1",
    title: "Application Foundation & Infrastructure",
    description:
      "Modular repository layout, FastAPI backend, React/Tailwind UI, Docker Compose, PostgreSQL, Qdrant, internal network isolation, and live health checks.",
    status: "Active" as const,
  },
  {
    phase: "Phase 2",
    title: "RAG & Policy Knowledge Engine",
    description: "Policy ingestion, FastEmbed semantic embeddings, Qdrant collections, and retrieval.",
    status: "Planned" as const,
  },
  {
    phase: "Phase 3",
    title: "LangGraph, MCP, Employee Services & Guardrails",
    description: "Agentic orchestration, official MCP SDK tools, ticket workflows, and security guardrails.",
    status: "Planned" as const,
  },
  {
    phase: "Phase 4",
    title: "Voice Interaction & Service Desk Workspace",
    description: "Groq Whisper STT integration and full interactive HR & IT service desk interface.",
    status: "Planned" as const,
  },
  {
    phase: "Phase 5",
    title: "End-to-End Testing, Documentation & Deployment",
    description: "Automated verification suite, operational guides, and deployment hardening.",
    status: "Planned" as const,
  },
];

export default function App() {
  const [snapshot, setSnapshot] = useState<ConnectivitySnapshot | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const runCheck = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    try {
      const next = await fetchConnectivitySnapshot(signal);
      if (!signal?.aborted) {
        setSnapshot(next);
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void runCheck(controller.signal);
    return () => controller.abort();
  }, [runCheck]);

  const version = snapshot?.info?.version ?? snapshot?.live?.version ?? "0.1.0";
  const environment = snapshot?.info?.environment ?? snapshot?.live?.environment ?? null;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <Header version={version} environment={environment} />

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-10 px-6 py-10">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
          <div className="max-w-3xl space-y-3">
            <p className="text-xs font-semibold tracking-wider text-indigo-600 uppercase">
              Infrastructure Foundation
            </p>
            <h2 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
              Intelligent Enterprise HR &amp; IT Service Desk Platform
            </h2>
            <p className="text-sm leading-6 text-slate-600 sm:text-base">
              Phase 1 establishes the production-oriented application foundation: React, TypeScript,
              Vite, and Tailwind CSS served by Nginx, connected over an internal Docker network to a
              FastAPI backend, PostgreSQL, and Qdrant. No simulated metrics or placeholder AI
              responses are shown here.
            </p>
          </div>
        </section>

        <SystemStatusPanel
          snapshot={snapshot}
          loading={loading}
          onRefresh={() => void runCheck()}
        />

        <section aria-labelledby="roadmap-heading" className="space-y-4">
          <div className="flex items-center gap-2">
            <Layers className="h-5 w-5 text-slate-700" aria-hidden="true" />
            <h2 id="roadmap-heading" className="text-lg font-semibold text-slate-900">
              Platform Roadmap
            </h2>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
            <ul className="divide-y divide-slate-100">
              {ROADMAP_PHASES.map((item) => (
                <li
                  key={item.phase}
                  className="flex flex-col justify-between gap-2 px-5 py-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-500">
                        {item.phase}
                      </span>
                      <span className="text-sm font-semibold text-slate-900">{item.title}</span>
                    </div>
                    <p className="text-xs text-slate-600">{item.description}</p>
                  </div>

                  <span
                    className={`w-fit shrink-0 rounded-full border px-2.5 py-0.5 text-xs font-medium ${
                      item.status === "Active"
                        ? "border-indigo-200 bg-indigo-50 text-indigo-700"
                        : "border-slate-200 bg-slate-50 text-slate-500"
                    }`}
                  >
                    {item.status}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-4 text-xs text-slate-500">
          <span>HelpDeskOps AI · Phase 1 Foundation</span>
          <div className="flex items-center gap-4">
            <a href="/health/live" target="_blank" rel="noreferrer" className="hover:text-slate-900">
              /health/live
            </a>
            <a href="/health/ready" target="_blank" rel="noreferrer" className="hover:text-slate-900">
              /health/ready
            </a>
            <a href="/api/v1/info" target="_blank" rel="noreferrer" className="hover:text-slate-900">
              /api/v1/info
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}

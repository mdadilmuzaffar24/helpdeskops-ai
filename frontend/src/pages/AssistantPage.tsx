import {
  AlertTriangle,
  Bot,
  Loader2,
  Mic,
  Pause,
  Play,
  Plus,
  Send,
  ShieldAlert,
  Square,
  User,
  Volume2,
  Wrench,
  X,
} from "lucide-react";
import { type FormEvent, useCallback, useEffect, useRef, useState } from "react";

import { CitationCard } from "../components/CitationCard";
import { SafeMarkdownText } from "../components/SafeMarkdownText";
import { TraceTimeline } from "../components/TraceTimeline";
import { type RecordedAudio, useVoiceRecorder } from "../hooks/useVoiceRecorder";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import { api, ApiError } from "../lib/api";
import type { AppPreferences } from "../lib/preferences";
import type { AgentChatResponse, CitationItem, TraceStep } from "../types/api";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  origin: "text" | "voice";
  text: string;
  timestamp: string;
  // Assistant metadata
  status?: string;
  route?: string;
  generationMode?: string;
  guardrailOutcome?: string;
  citations?: CitationItem[];
  toolSummary?: Record<string, unknown> | null;
  trace?: TraceStep[];
  processingMs?: number;
  transcriptionMs?: number;
  sttModel?: string;
  redactedCategories?: string[];
  runId?: string;
  isError?: boolean;
}

const SUGGESTED_QUESTIONS = [
  "What is our annual leave entitlement?",
  "How many leave days do I have remaining?",
  "How do I reset my company password?",
  "Create a support ticket for my VPN issue.",
  "List my open support tickets.",
];

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function statusBadgeClasses(status?: string): string {
  if (status === "security_refusal" || status === "authorization_refusal") {
    return "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300";
  }
  if (status === "out_of_scope_refusal" || status === "unsupported" || status === "clarification_required") {
    return "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300";
  }
  return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300";
}

interface AssistantPageProps {
  preferences: AppPreferences;
  onTicketCreated?: () => void;
}

export function AssistantPage({ preferences, onTicketCreated }: AssistantPageProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [phase, setPhase] = useState<"idle" | "transcribing" | "thinking">("idle");
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [expandedTraceId, setExpandedTraceId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const busyRef = useRef(false);
  const sessionIdRef = useRef(`session-${crypto.randomUUID().slice(0, 8)}`);

  const tts = useSpeechSynthesis({
    enabled: preferences.ttsEnabled,
    voiceUri: preferences.ttsVoiceUri,
    rate: preferences.ttsRate,
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, phase]);

  const appendAssistantResult = useCallback(
    (
      origin: "text" | "voice",
      resp: AgentChatResponse,
      extra?: { transcriptionMs?: number; sttModel?: string; totalMs?: number },
    ) => {
      const msgId = `a-${crypto.randomUUID()}`;
      const assistantMsg: ChatMessage = {
        id: msgId,
        role: "assistant",
        origin,
        text: resp.answer,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        status: resp.status,
        route: resp.selected_route,
        generationMode: resp.generation_mode,
        guardrailOutcome: resp.guardrail_outcome,
        citations: resp.citations,
        toolSummary: resp.tool_result_summary,
        trace: resp.execution_trace,
        processingMs: extra?.totalMs ?? resp.processing_ms,
        transcriptionMs: extra?.transcriptionMs,
        sttModel: extra?.sttModel,
        redactedCategories: resp.redacted_categories,
        runId: resp.run_id,
      };
      setMessages((prev) => [...prev, assistantMsg]);

      if (resp.selected_route === "ticket_creation" && resp.status === "success") {
        onTicketCreated?.();
      }
      if (origin === "voice" && preferences.ttsEnabled && preferences.ttsAutoPlayVoice) {
        tts.speak(msgId, resp.answer, true);
      }
    },
    [onTicketCreated, preferences.ttsAutoPlayVoice, preferences.ttsEnabled, tts],
  );

  const sendText = useCallback(
    async (question: string) => {
      const trimmed = question.trim();
      if (!trimmed || busyRef.current) return;
      busyRef.current = true;
      setBannerError(null);
      setInput("");
      tts.stop();

      setMessages((prev) => [
        ...prev,
        {
          id: `u-${crypto.randomUUID()}`,
          role: "user",
          origin: "text",
          text: trimmed,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
      setPhase("thinking");

      try {
        const resp = await api.agentChat({
          question: trimmed,
          client_request_id: crypto.randomUUID(),
          session_id: sessionIdRef.current,
        });
        appendAssistantResult("text", resp);
      } catch (err) {
        const message = err instanceof ApiError ? err.message : "Unable to reach the service desk API.";
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${crypto.randomUUID()}`,
            role: "assistant",
            origin: "text",
            text: message,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            isError: true,
          },
        ]);
      } finally {
        setPhase("idle");
        busyRef.current = false;
      }
    },
    [appendAssistantResult, tts],
  );

  const handleVoiceComplete = useCallback(
    async (audio: RecordedAudio) => {
      if (busyRef.current) return;
      busyRef.current = true;
      setBannerError(null);
      tts.stop();
      setPhase("transcribing");

      try {
        const resp = await api.agentVoice(audio.blob, audio.filename, {
          client_request_id: crypto.randomUUID(),
          session_id: sessionIdRef.current,
        });
        setMessages((prev) => [
          ...prev,
          {
            id: `u-${crypto.randomUUID()}`,
            role: "user",
            origin: "voice",
            text: resp.safe_transcript,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            redactedCategories: resp.transcript_redacted_categories,
          },
        ]);
        appendAssistantResult("voice", resp, {
          transcriptionMs: resp.transcription_ms,
          sttModel: resp.stt_model,
          totalMs: resp.total_processing_ms,
        });
      } catch (err) {
        const message =
          err instanceof ApiError
            ? err.message
            : "Voice transcription failed. You can continue using text chat.";
        setBannerError(message);
      } finally {
        setPhase("idle");
        busyRef.current = false;
      }
    },
    [appendAssistantResult, tts],
  );

  const recorder = useVoiceRecorder(handleVoiceComplete);
  const isBusy = phase !== "idle";

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void sendText(input);
  };

  const handleNewConversation = () => {
    tts.stop();
    recorder.cancelRecording();
    setMessages([]);
    setBannerError(null);
    setExpandedTraceId(null);
    sessionIdRef.current = `session-${crypto.randomUUID().slice(0, 8)}`;
  };

  return (
    <div className="mx-auto flex h-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
      {/* Workspace header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3 dark:border-slate-800">
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
          <span className="inline-flex h-2 w-2 rounded-full bg-indigo-600" />
          <span className="font-medium">Single-turn request routing</span>
          <span className="text-slate-400">·</span>
          <span>Same guardrails for text &amp; voice</span>
        </div>

        <button
          type="button"
          onClick={handleNewConversation}
          disabled={isBusy}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          <Plus className="h-3.5 w-3.5" />
          New conversation
        </button>
      </div>

      {/* Notices */}
      {(bannerError || recorder.error || tts.blockedNotice) && (
        <div className="space-y-2 border-b border-slate-200 bg-slate-50 px-5 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
          {(bannerError || recorder.error) && (
            <div className="flex items-start justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300">
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{bannerError || recorder.error}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setBannerError(null);
                  recorder.clearError();
                }}
                aria-label="Dismiss error"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
          {tts.blockedNotice && (
            <div className="flex items-start justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
              <div className="flex items-start gap-2">
                <Volume2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{tts.blockedNotice}</span>
              </div>
              <button type="button" onClick={tts.clearBlockedNotice} aria-label="Dismiss notice">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>
      )}

      {/* Conversation feed */}
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-6">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center py-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-400">
              <Bot className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-white">
              How can I help you today?
            </h2>
            <p className="mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">
              Ask about HR or IT policies, check your authorized leave balance, or create and track
              support tickets using text or your microphone.
            </p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {SUGGESTED_QUESTIONS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void sendText(q)}
                  disabled={isBusy || recorder.state === "recording"}
                  className="cursor-pointer rounded-full border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/60"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === "user";
            const isPlayingThis = tts.activeMessageId === msg.id && tts.speechState === "speaking";
            const isPausedThis = tts.activeMessageId === msg.id && tts.speechState === "paused";
            const traceOpen = expandedTraceId === msg.id;

            return (
              <div
                key={msg.id}
                className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}
              >
                {!isUser && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
                    <Bot className="h-4 w-4" />
                  </div>
                )}

                <div
                  className={`max-w-[85%] space-y-3 rounded-2xl px-4 py-3 ${
                    isUser
                      ? "bg-indigo-600 text-white"
                      : msg.isError
                        ? "border border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200"
                        : "border border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40"
                  }`}
                >
                  {isUser ? (
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-[11px] opacity-80">
                        {msg.origin === "voice" && <Mic className="h-3 w-3" />}
                        <span>{msg.origin === "voice" ? "Voice transcript" : "You"}</span>
                        <span>· {msg.timestamp}</span>
                      </div>
                      <p className="text-sm leading-6">{msg.text}</p>
                    </div>
                  ) : (
                    <>
                      {/* Metadata pills */}
                      {!msg.isError && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          {msg.status && (
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium ${statusBadgeClasses(msg.status)}`}
                            >
                              {(msg.status === "security_refusal" ||
                                msg.status === "authorization_refusal") && (
                                <ShieldAlert className="h-3 w-3" />
                              )}
                              {msg.status}
                            </span>
                          )}
                          {msg.route && (
                            <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 font-mono text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                              route: {msg.route}
                            </span>
                          )}
                          {msg.generationMode && (
                            <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 font-mono text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
                              {msg.generationMode}
                            </span>
                          )}
                          {msg.redactedCategories && msg.redactedCategories.length > 0 && (
                            <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                              redacted: {msg.redactedCategories.join(", ")}
                            </span>
                          )}
                        </div>
                      )}

                      <SafeMarkdownText text={msg.text} />

                      {/* Tool result summary */}
                      {msg.toolSummary && (
                        <div className="rounded-lg border border-indigo-200/70 bg-indigo-50/60 px-3 py-2 text-xs dark:border-indigo-900/60 dark:bg-indigo-950/40">
                          <div className="flex items-center gap-1.5 font-semibold text-indigo-800 dark:text-indigo-300">
                            <Wrench className="h-3.5 w-3.5" />
                            <span>MCP tool executed: {String(msg.toolSummary.tool_name ?? "tool")}</span>
                          </div>
                        </div>
                      )}

                      {/* Citations */}
                      {msg.citations && msg.citations.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
                            Supporting Policy Citations
                          </p>
                          <div className="grid gap-2">
                            {msg.citations.map((c) => (
                              <CitationCard key={c.chunk_id} citation={c} />
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Actions & measured timing */}
                      {!msg.isError && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-2 text-[11px] text-slate-500 dark:border-slate-700/70 dark:text-slate-400">
                          <div className="flex flex-wrap items-center gap-2">
                            {tts.isSupported && preferences.ttsEnabled && (
                              <div className="flex items-center gap-1">
                                {!isPlayingThis && !isPausedThis && (
                                  <button
                                    type="button"
                                    onClick={() => tts.speak(msg.id, msg.text, false)}
                                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                                  >
                                    <Play className="h-3 w-3" />
                                    Play Answer
                                  </button>
                                )}
                                {isPlayingThis && (
                                  <button
                                    type="button"
                                    onClick={tts.pause}
                                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300"
                                  >
                                    <Pause className="h-3 w-3" />
                                    Pause
                                  </button>
                                )}
                                {isPausedThis && (
                                  <button
                                    type="button"
                                    onClick={tts.resume}
                                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-indigo-200 bg-indigo-50 px-2 py-0.5 font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300"
                                  >
                                    <Play className="h-3 w-3" />
                                    Resume
                                  </button>
                                )}
                                {(isPlayingThis || isPausedThis) && (
                                  <button
                                    type="button"
                                    onClick={tts.stop}
                                    className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                                  >
                                    <Square className="h-3 w-3" />
                                    Stop
                                  </button>
                                )}
                              </div>
                            )}

                            {msg.trace && msg.trace.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setExpandedTraceId(traceOpen ? null : msg.id)}
                                className="cursor-pointer font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                              >
                                {traceOpen ? "Hide trace" : `View trace (${msg.trace.length} nodes)`}
                              </button>
                            )}
                          </div>

                          <span className="font-mono">
                            {msg.transcriptionMs !== undefined && `STT ${msg.transcriptionMs.toFixed(0)} ms · `}
                            {msg.processingMs !== undefined && `Total ${msg.processingMs.toFixed(0)} ms`}
                          </span>
                        </div>
                      )}

                      {traceOpen && msg.trace && (
                        <div className="pt-1">
                          <TraceTimeline trace={msg.trace} />
                        </div>
                      )}
                    </>
                  )}
                </div>

                {isUser && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-100">
                    <User className="h-4 w-4" />
                  </div>
                )}
              </div>
            );
          })
        )}

        {phase !== "idle" && (
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <Loader2 className="h-4 w-4 animate-spin" />
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {phase === "transcribing"
                ? "Transcribing audio via Groq Whisper..."
                : "Running LangGraph workflow & guardrails..."}
            </div>
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div className="border-t border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900">
        {recorder.state === "recording" ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 dark:border-rose-900 dark:bg-rose-950/60">
            <div className="flex items-center gap-2.5 text-sm font-medium text-rose-700 dark:text-rose-300">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-600" />
              <span>Recording</span>
              <span className="font-mono">
                {formatTimer(recorder.elapsedSec)} / {formatTimer(recorder.maxSeconds)}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={recorder.cancelRecording}
                className="cursor-pointer rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={recorder.stopRecording}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-700"
              >
                <Square className="h-3.5 w-3.5" />
                Stop &amp; Send
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void recorder.startRecording()}
              disabled={isBusy || recorder.state === "requesting_permission"}
              title={recorder.isSupported ? "Start voice recording (max 30s)" : "Voice recording unsupported in this browser"}
              aria-label="Start voice recording"
              className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700 transition hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-indigo-950"
            >
              <Mic className="h-4.5 w-4.5" />
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isBusy}
              maxLength={1000}
              placeholder="Ask about HR/IT policies, leave balance, or support tickets..."
              aria-label="Message input"
              className="h-10 min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />

            <button
              type="submit"
              disabled={isBusy || !input.trim()}
              aria-label="Send message"
              className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        )}

        <p className="mt-2 text-[11px] text-slate-500 dark:text-slate-400">
          Voice recordings (max 30 s, 8 MB) are processed in memory by the configured external Groq
          Whisper STT provider and are not permanently stored. Use fictional data only.
        </p>
      </div>
    </div>
  );
}

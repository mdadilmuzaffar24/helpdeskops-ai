import {
  AlertTriangle,
  BookOpen,
  Bot,
  Check,
  Copy,
  Loader2,
  Mic,
  Pause,
  Play,
  Plus,
  Send,
  ShieldAlert,
  Sparkles,
  Square,
  Ticket,
  User,
  UserCheck,
  Volume2,
  Wrench,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  type FormEvent,
  type KeyboardEvent,
  type MutableRefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { CitationCard } from "../components/CitationCard";
import { SafeMarkdownText } from "../components/SafeMarkdownText";
import { TraceTimeline } from "../components/TraceTimeline";
import { SpeakingIndicator, VoiceWaveform } from "../components/VoiceWaveform";
import type { ChatRequestPhase } from "../hooks/useAssistantChat";
import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import { type RecordedAudio, useVoiceRecorder } from "../hooks/useVoiceRecorder";
import type { ChatMessage } from "../lib/chatStorage";
import { CARD_TRANSITION, EASE_OUT_EXPO } from "../lib/motion";
import type { AppPreferences } from "../lib/preferences";

const SUGGESTED_QUESTIONS: Array<{ text: string; category: string; icon: typeof BookOpen }> = [
  { text: "What is our annual leave entitlement?", category: "HR Policy", icon: BookOpen },
  { text: "How many leave days do I have remaining?", category: "Employee Data", icon: UserCheck },
  { text: "How do I reset my company password?", category: "IT Policy", icon: BookOpen },
  { text: "Create an IT support ticket for my VPN issue.", category: "Ticket Action", icon: Ticket },
  { text: "List my active support tickets.", category: "Ticket Lookup", icon: Ticket },
];

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function statusBadgeClasses(status?: string): string {
  if (status === "security_refusal" || status === "authorization_refusal") {
    return "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/80 dark:bg-rose-950/60 dark:text-rose-300";
  }
  if (
    status === "out_of_scope_refusal" ||
    status === "unsupported" ||
    status === "clarification_required"
  ) {
    return "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/80 dark:bg-amber-950/60 dark:text-amber-300";
  }
  return "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-900/80 dark:bg-emerald-950/60 dark:text-emerald-300";
}

function routeMeta(route?: string): { label: string; tone: string } {
  switch (route) {
    case "policy_rag":
      return {
        label: "Knowledge Retrieval",
        tone: "border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-900/80 dark:bg-cyan-950/50 dark:text-cyan-300",
      };
    case "employee_profile":
    case "leave_balance":
      return {
        label: "Employee Data (MCP)",
        tone: "border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-900/80 dark:bg-indigo-950/50 dark:text-indigo-300",
      };
    case "ticket_creation":
    case "ticket_status":
    case "ticket_list":
      return {
        label: "Ticket Operation (MCP)",
        tone: "border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-900/80 dark:bg-violet-950/50 dark:text-violet-300",
      };
    case "refusal":
      return {
        label: "Guardrail Refusal",
        tone: "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/80 dark:bg-rose-950/50 dark:text-rose-300",
      };
    default:
      return {
        label: route ?? "unknown",
        tone: "border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-slate-600 dark:text-slate-300",
      };
  }
}

interface AssistantChatController {
  messages: ChatMessage[];
  phase: ChatRequestPhase;
  isBusy: boolean;
  bannerError: string | null;
  sendText: (question: string) => Promise<void>;
  sendVoice: (audio: RecordedAudio) => Promise<void>;
  clearConversation: () => void;
  clearBannerError: () => void;
}

interface AssistantPageProps {
  preferences: AppPreferences;
  chat: AssistantChatController;
  voiceAutoPlayRef: MutableRefObject<((messageId: string, safeAnswer: string) => void) | null>;
}

export function AssistantPage({ preferences, chat, voiceAutoPlayRef }: AssistantPageProps) {
  const { messages, phase, isBusy, bannerError } = chat;
  const [input, setInput] = useState("");
  const [expandedTraceId, setExpandedTraceId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const hasMountedScrollRef = useRef(false);

  const tts = useSpeechSynthesis({
    enabled: preferences.ttsEnabled,
    voiceUri: preferences.ttsVoiceUri,
    rate: preferences.ttsRate,
  });

  // Register live TTS auto-play only while AssistantPage is mounted so
  // navigating away or restoring history never triggers unexpected playback.
  useEffect(() => {
    voiceAutoPlayRef.current = (messageId: string, safeAnswer: string) => {
      if (preferences.ttsEnabled && preferences.ttsAutoPlayVoice) {
        tts.speak(messageId, safeAnswer, true);
      }
    };
    return () => {
      voiceAutoPlayRef.current = null;
    };
  }, [preferences.ttsAutoPlayVoice, preferences.ttsEnabled, tts, voiceAutoPlayRef]);

  useEffect(() => {
    if (!hasMountedScrollRef.current) {
      hasMountedScrollRef.current = true;
      if (messages.length > 0) {
        bottomRef.current?.scrollIntoView({ behavior: "auto" });
      }
      return;
    }
    bottomRef.current?.scrollIntoView({ behavior: preferences.reducedMotion ? "auto" : "smooth" });
  }, [messages, phase, preferences.reducedMotion]);

  const sendText = useCallback(
    async (question: string) => {
      const trimmed = question.trim();
      if (!trimmed || isBusy) return;
      setInput("");
      tts.stop();
      await chat.sendText(trimmed);
    },
    [chat, isBusy, tts],
  );

  const handleVoiceComplete = useCallback(
    async (audio: RecordedAudio) => {
      if (isBusy) return;
      tts.stop();
      await chat.sendVoice(audio);
    },
    [chat, isBusy, tts],
  );

  const recorder = useVoiceRecorder(handleVoiceComplete);

  const statusLabel = (() => {
    if (recorder.state === "requesting_permission") return "Requesting mic...";
    if (recorder.state === "recording") return "Recording audio";
    if (phase === "uploading_voice") return "Processing voice request";
    if (phase === "processing") return "Processing request";
    if (tts.speechState === "speaking") return "Speaking answer";
    if (tts.speechState === "paused") return "Playback paused";
    if (bannerError || recorder.error) return "Error";
    return "Ready";
  })();

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void sendText(input);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      void sendText(input);
    }
  };

  const handleCopy = async (id: string, safeText: string) => {
    try {
      await navigator.clipboard.writeText(safeText);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
    } catch {
      // clipboard unavailable
    }
  };

  const handleNewConversation = () => {
    tts.stop();
    recorder.cancelRecording();
    setInput("");
    setExpandedTraceId(null);
    chat.clearConversation();
  };

  return (
    <div className="hd-surface mx-auto flex h-full max-w-4xl flex-col overflow-hidden rounded-2xl">
      {/* Workspace header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-5 py-3">
        <div
          className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300"
          aria-live="polite"
        >
          {tts.speechState === "speaking" ? (
            <SpeakingIndicator />
          ) : (
            <span
              className={`h-2 w-2 rounded-full ${
                recorder.state === "recording"
                  ? "bg-rose-500"
                  : isBusy
                    ? "bg-indigo-500"
                    : bannerError || recorder.error
                      ? "bg-rose-500"
                      : "bg-emerald-500"
              }`}
            />
          )}
          <span className="font-medium text-slate-800 dark:text-slate-100">{statusLabel}</span>
          <span className="hidden text-slate-400 sm:inline">·</span>
          <span className="hidden text-slate-500 sm:inline dark:text-slate-400">
            Single-turn routing · identical text &amp; voice guardrails
          </span>
        </div>

        <button
          type="button"
          onClick={handleNewConversation}
          disabled={isBusy}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 active:scale-[0.98] disabled:opacity-50 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <Plus className="h-3.5 w-3.5" />
          New conversation
        </button>
      </div>

      {/* Notices */}
      <AnimatePresence>
        {(bannerError || recorder.error || tts.blockedNotice) && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5"
          >
            <div className="space-y-2 py-2.5">
              {(bannerError || recorder.error) && (
                <div
                  role="alert"
                  className="flex items-start justify-between gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/80 dark:bg-rose-950/60 dark:text-rose-300"
                >
                  <div className="flex items-start gap-2">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{bannerError || recorder.error}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      chat.clearBannerError();
                      recorder.clearError();
                    }}
                    aria-label="Dismiss error"
                    className="cursor-pointer opacity-80 hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
              {tts.blockedNotice && (
                <div className="flex items-start justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/80 dark:bg-amber-950/60 dark:text-amber-200">
                  <div className="flex items-start gap-2">
                    <Volume2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{tts.blockedNotice}</span>
                  </div>
                  <button
                    type="button"
                    onClick={tts.clearBlockedNotice}
                    aria-label="Dismiss notice"
                    className="cursor-pointer opacity-80 hover:opacity-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Conversation feed */}
      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 py-6 sm:px-6">
        {messages.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.28, ease: EASE_OUT_EXPO }}
            className="flex h-full flex-col items-center justify-center py-8 text-center"
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-md">
              <Sparkles className="h-7 w-7" />
            </div>
            <h2 className="mt-5 text-xl font-semibold tracking-tight text-slate-900 dark:text-white">
              Enterprise HR &amp; IT Service Desk
            </h2>
            <p className="mt-2 max-w-lg text-sm leading-6 text-slate-500 dark:text-slate-400">
              Ask policy questions with cited sources, check your authorized leave balance, or log
              and track IT tickets by text or microphone. Each message is processed independently.
            </p>

            <div className="mt-7 grid w-full max-w-2xl gap-2.5 sm:grid-cols-2">
              {SUGGESTED_QUESTIONS.map((item, idx) => {
                const Icon = item.icon;
                return (
                  <motion.button
                    key={item.text}
                    type="button"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{
                      duration: 0.2,
                      delay: 0.08 + idx * 0.045,
                      ease: EASE_OUT_EXPO,
                    }}
                    onClick={() => void sendText(item.text)}
                    disabled={isBusy || recorder.state === "recording"}
                    className={`group flex cursor-pointer items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 text-left transition hover:border-indigo-400/80 hover:bg-indigo-50/40 active:scale-[0.99] disabled:opacity-50 dark:hover:border-indigo-700 dark:hover:bg-indigo-950/30 ${
                      idx === SUGGESTED_QUESTIONS.length - 1 ? "sm:col-span-2" : ""
                    }`}
                  >
                    <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[var(--bg-elevated)] text-indigo-600 transition group-hover:bg-indigo-100 dark:text-indigo-400 dark:group-hover:bg-indigo-950">
                      <Icon className="h-3.5 w-3.5" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold tracking-wide text-slate-400 uppercase dark:text-slate-500">
                        {item.category}
                      </p>
                      <p className="mt-0.5 text-xs font-medium text-slate-800 dark:text-slate-100">
                        {item.text}
                      </p>
                    </div>
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        ) : (
          messages.map((msg) => {
            const isUser = msg.role === "user";
            const isPlayingThis = tts.activeMessageId === msg.id && tts.speechState === "speaking";
            const isPausedThis = tts.activeMessageId === msg.id && tts.speechState === "paused";
            const traceOpen = expandedTraceId === msg.id;
            const rMeta = routeMeta(msg.route);

            return (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={CARD_TRANSITION}
                className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}
              >
                {!isUser && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white shadow-xs">
                    <Bot className="h-4 w-4" />
                  </div>
                )}

                <div
                  className={`max-w-[86%] space-y-3 rounded-2xl px-4 py-3 ${
                    isUser
                      ? "bg-indigo-600 text-white shadow-xs"
                      : msg.isError
                        ? "border border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200"
                        : "border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/65"
                  }`}
                >
                  {isUser ? (
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-[11px] opacity-80">
                        {msg.origin === "voice" && <Mic className="h-3 w-3" />}
                        <span>{msg.origin === "voice" ? "Safe voice transcript" : "You"}</span>
                        <span>· {msg.timestamp}</span>
                      </div>
                      <p className="text-sm leading-6">{msg.text}</p>
                    </div>
                  ) : (
                    <>
                      {!msg.isError && (
                        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                          {msg.status && (
                            <span
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium ${statusBadgeClasses(msg.status)}`}
                            >
                              {(msg.status === "security_refusal" ||
                                msg.status === "authorization_refusal") && (
                                <ShieldAlert className="h-3 w-3" />
                              )}
                              {msg.status}
                            </span>
                          )}
                          {msg.route && (
                            <span className={`rounded-md border px-2 py-0.5 font-medium ${rMeta.tone}`}>
                              {rMeta.label}
                            </span>
                          )}
                          {msg.generationMode && (
                            <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                              {msg.generationMode}
                            </span>
                          )}
                          {msg.redactedCategories && msg.redactedCategories.length > 0 && (
                            <span className="rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-amber-800 dark:border-amber-900/80 dark:bg-amber-950/60 dark:text-amber-300">
                              redacted: {msg.redactedCategories.join(", ")}
                            </span>
                          )}
                        </div>
                      )}

                      {!msg.isError && msg.generationMode === "extractive_fallback" && (
                        <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/70 dark:bg-amber-950/45 dark:text-amber-200">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>
                            Using retrieved policy excerpts because AI generation is temporarily
                            unavailable.
                          </span>
                        </div>
                      )}

                      <SafeMarkdownText text={msg.text} />

                      {msg.toolSummary && (
                        <div className="rounded-lg border border-indigo-200/80 bg-indigo-50/60 px-3 py-2 text-xs dark:border-indigo-900/60 dark:bg-indigo-950/40">
                          <div className="flex items-center gap-1.5 font-semibold text-indigo-800 dark:text-indigo-300">
                            <Wrench className="h-3.5 w-3.5" />
                            <span>
                              MCP tool executed:{" "}
                              <code className="font-mono">
                                {String(msg.toolSummary.tool_name ?? "tool")}
                              </code>
                            </span>
                          </div>
                        </div>
                      )}

                      {msg.citations && msg.citations.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase dark:text-slate-500">
                            Supporting Policy Citations
                          </p>
                          <div className="grid gap-2">
                            {msg.citations.map((c) => (
                              <CitationCard key={c.chunk_id} citation={c} />
                            ))}
                          </div>
                        </div>
                      )}

                      {!msg.isError && (
                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5 text-[11px] text-slate-500 dark:text-slate-400">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {tts.isSupported && preferences.ttsEnabled && (
                              <>
                                {!isPlayingThis && !isPausedThis && (
                                  <button
                                    type="button"
                                    onClick={() => tts.speak(msg.id, msg.text, false)}
                                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 font-medium text-slate-700 transition hover:bg-slate-100 active:scale-95 dark:text-slate-200 dark:hover:bg-slate-800"
                                  >
                                    <Play className="h-3 w-3" />
                                    Play Answer
                                  </button>
                                )}
                                {isPlayingThis && (
                                  <>
                                    <SpeakingIndicator />
                                    <button
                                      type="button"
                                      onClick={tts.pause}
                                      className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300"
                                    >
                                      <Pause className="h-3 w-3" />
                                      Pause
                                    </button>
                                  </>
                                )}
                                {isPausedThis && (
                                  <button
                                    type="button"
                                    onClick={tts.resume}
                                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-1 font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950 dark:text-indigo-300"
                                  >
                                    <Play className="h-3 w-3" />
                                    Resume
                                  </button>
                                )}
                                {(isPlayingThis || isPausedThis) && (
                                  <button
                                    type="button"
                                    onClick={tts.stop}
                                    className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                                  >
                                    <Square className="h-3 w-3" />
                                    Stop
                                  </button>
                                )}
                              </>
                            )}

                            <button
                              type="button"
                              onClick={() => void handleCopy(msg.id, msg.text)}
                              aria-label="Copy safe answer"
                              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 font-medium text-slate-600 transition hover:bg-slate-100 active:scale-95 dark:text-slate-300 dark:hover:bg-slate-800"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-500" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  Copy
                                </>
                              )}
                            </button>

                            {msg.trace && msg.trace.length > 0 && (
                              <button
                                type="button"
                                onClick={() => setExpandedTraceId(traceOpen ? null : msg.id)}
                                className="cursor-pointer px-1.5 py-1 font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                              >
                                {traceOpen ? "Hide trace" : `Trace (${msg.trace.length})`}
                              </button>
                            )}
                          </div>

                          <span className="font-mono tabular-nums">
                            {msg.transcriptionMs !== undefined &&
                              `STT ${msg.transcriptionMs.toFixed(0)} ms · `}
                            {msg.processingMs !== undefined && `${msg.processingMs.toFixed(0)} ms`}
                          </span>
                        </div>
                      )}

                      <AnimatePresence initial={false}>
                        {traceOpen && msg.trace && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.2, ease: EASE_OUT_EXPO }}
                            className="overflow-hidden pt-1"
                          >
                            <TraceTimeline trace={msg.trace} />
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </>
                  )}
                </div>

                {isUser && (
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-100">
                    <User className="h-4 w-4" />
                  </div>
                )}
              </motion.div>
            );
          })
        )}

        <AnimatePresence>
          {isBusy && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-3"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-violet-600 text-white">
                <Loader2 className="h-4 w-4 animate-spin" />
              </div>
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-4 py-2.5 text-sm text-slate-600 dark:text-slate-300">
                {phase === "uploading_voice"
                  ? "Uploading audio & processing voice request..."
                  : "Processing request through LangGraph & guardrails..."}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div ref={bottomRef} />
      </div>

      {/* Composer */}
      <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
        <AnimatePresence mode="wait" initial={false}>
          {recorder.state === "recording" ? (
            <motion.div
              key="recording"
              initial={{ opacity: 0, scale: 0.99 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.99 }}
              transition={{ duration: 0.16, ease: EASE_OUT_EXPO }}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-2.5 dark:border-indigo-800/80 dark:bg-indigo-950/40"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3">
                <span className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-rose-500" />
                <VoiceWaveform stream={recorder.activeStream} active={true} height={28} />
                <span className="shrink-0 font-mono text-xs font-semibold text-slate-700 tabular-nums dark:text-slate-200">
                  {formatTimer(recorder.elapsedSec)} / {formatTimer(recorder.maxSeconds)}
                </span>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={recorder.cancelRecording}
                  className="h-8 cursor-pointer rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={recorder.stopRecording}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-xs font-medium text-white transition hover:bg-indigo-700 active:scale-95"
                >
                  <Square className="h-3 w-3 fill-current" />
                  Stop &amp; Send
                </button>
              </div>
            </motion.div>
          ) : (
            <motion.form
              key="text"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.14 }}
              onSubmit={handleSubmit}
              className="hd-brand-ring flex items-end gap-2 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/60 p-2 transition"
            >
              <motion.button
                whileHover={{ scale: 1.04 }}
                whileTap={{ scale: 0.94 }}
                type="button"
                onClick={() => void recorder.startRecording()}
                disabled={isBusy || recorder.state === "requesting_permission"}
                title={
                  recorder.isSupported
                    ? "Start voice recording (max 30s)"
                    : "Voice recording unsupported in this browser"
                }
                aria-label="Start voice recording"
                className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-slate-700 shadow-xs transition hover:border-indigo-400 hover:text-indigo-600 disabled:cursor-not-allowed disabled:opacity-50 dark:text-slate-200 dark:hover:text-indigo-400"
              >
                <Mic className="h-4 w-4" />
              </motion.button>

              <textarea
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                disabled={isBusy}
                maxLength={1000}
                placeholder="Ask about HR/IT policies, leave balance, or support tickets... (Enter to send)"
                aria-label="Message input"
                className="max-h-28 min-h-[40px] min-w-0 flex-1 resize-none bg-transparent px-2 py-2 text-sm leading-5 text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:opacity-60 dark:text-white"
              />

              <motion.button
                whileTap={{ scale: 0.95 }}
                type="submit"
                disabled={isBusy || !input.trim()}
                aria-label="Send message"
                className="inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-600 px-4 text-sm font-medium text-white shadow-xs transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">Send</span>
              </motion.button>
            </motion.form>
          )}
        </AnimatePresence>

        <p className="mt-2 text-[11px] leading-4 text-slate-500 dark:text-slate-400">
          Demo only: eligible synthetic chat history is stored temporarily in this browser
          tab&apos;s <code className="font-mono">sessionStorage</code> and cleared via{" "}
          <strong>New conversation</strong>. Each question is sent independently (no multi-turn
          memory). Voice audio (max 30 s, 8 MB) is processed in memory by Groq Whisper STT and not
          saved.
        </p>
      </div>
    </div>
  );
}

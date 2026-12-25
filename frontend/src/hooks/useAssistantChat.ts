import { useCallback, useEffect, useRef, useState } from "react";

import { api, ApiError } from "../lib/api";
import {
  type ChatMessage,
  clearStoredChat,
  loadStoredChat,
  saveStoredChat,
} from "../lib/chatStorage";
import type { AgentChatResponse } from "../types/api";
import type { RecordedAudio } from "./useVoiceRecorder";

export type ChatRequestPhase = "idle" | "uploading_voice" | "processing";

interface UseAssistantChatOptions {
  onTicketCreated?: () => void;
  onVoiceAssistantReply?: (messageId: string, safeAnswer: string) => void;
}

/**
 * Application-level state owner for the AI Assistant conversation.
 * Mounted in App.tsx so messages and in-flight requests survive page navigation,
 * and completed display-safe messages persist in tab-scoped sessionStorage.
 *
 * IMPORTANT: Never sends chat history to the backend. Every request remains single-turn.
 * Never replays stored requests or MCP actions upon mount or reload.
 */
export function useAssistantChat({
  onTicketCreated,
  onVoiceAssistantReply,
}: UseAssistantChatOptions) {
  const [messages, setMessages] = useState<ChatMessage[]>(() => loadStoredChat());
  const [phase, setPhase] = useState<ChatRequestPhase>("idle");
  const [bannerError, setBannerError] = useState<string | null>(null);

  const busyRef = useRef(false);
  const generationRef = useRef(0);
  const sessionIdRef = useRef(`session-${crypto.randomUUID().slice(0, 8)}`);

  // Keep latest callbacks in refs so async completions never invoke stale closures.
  const onTicketCreatedRef = useRef(onTicketCreated);
  const onVoiceReplyRef = useRef(onVoiceAssistantReply);
  useEffect(() => {
    onTicketCreatedRef.current = onTicketCreated;
    onVoiceReplyRef.current = onVoiceAssistantReply;
  }, [onTicketCreated, onVoiceAssistantReply]);

  // Persist completed display-safe messages whenever history changes.
  useEffect(() => {
    saveStoredChat(messages);
  }, [messages]);

  const appendAssistantResult = useCallback(
    (
      gen: number,
      origin: "text" | "voice",
      resp: AgentChatResponse,
      extra?: { transcriptionMs?: number; sttModel?: string; totalMs?: number },
    ) => {
      // Ignore stale completion if user started a New Conversation while request was in flight.
      if (gen !== generationRef.current) return;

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
        onTicketCreatedRef.current?.();
      }
      if (origin === "voice") {
        onVoiceReplyRef.current?.(msgId, resp.answer);
      }
    },
    [],
  );

  const sendText = useCallback(
    async (question: string) => {
      const trimmed = question.trim();
      if (!trimmed || busyRef.current) return;
      busyRef.current = true;
      const gen = generationRef.current;
      setBannerError(null);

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
      setPhase("processing");

      try {
        const resp = await api.agentChat({
          question: trimmed,
          client_request_id: crypto.randomUUID(),
          session_id: sessionIdRef.current,
        });
        appendAssistantResult(gen, "text", resp);
      } catch (err) {
        if (gen !== generationRef.current) return;
        const message =
          err instanceof ApiError ? err.message : "Unable to reach the service desk API.";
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
        if (gen === generationRef.current) {
          setPhase("idle");
        }
        busyRef.current = false;
      }
    },
    [appendAssistantResult],
  );

  const sendVoice = useCallback(
    async (audio: RecordedAudio) => {
      if (busyRef.current) return;
      busyRef.current = true;
      const gen = generationRef.current;
      setBannerError(null);
      setPhase("uploading_voice");

      try {
        const resp = await api.agentVoice(audio.blob, audio.filename, {
          client_request_id: crypto.randomUUID(),
          session_id: sessionIdRef.current,
        });
        if (gen !== generationRef.current) return;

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
        appendAssistantResult(gen, "voice", resp, {
          transcriptionMs: resp.transcription_ms,
          sttModel: resp.stt_model,
          totalMs: resp.total_processing_ms,
        });
      } catch (err) {
        if (gen !== generationRef.current) return;
        const message =
          err instanceof ApiError
            ? err.message
            : "Voice transcription failed. You can continue using text chat.";
        setBannerError(message);
      } finally {
        if (gen === generationRef.current) {
          setPhase("idle");
        }
        busyRef.current = false;
      }
    },
    [appendAssistantResult],
  );

  const clearConversation = useCallback(() => {
    // Advance generation so any in-flight response cannot append into the cleared chat.
    generationRef.current += 1;
    setMessages([]);
    setBannerError(null);
    setPhase("idle");
    sessionIdRef.current = `session-${crypto.randomUUID().slice(0, 8)}`;
    clearStoredChat();
  }, []);

  const clearBannerError = useCallback(() => setBannerError(null), []);

  return {
    messages,
    phase,
    isBusy: phase !== "idle",
    bannerError,
    sendText,
    sendVoice,
    clearConversation,
    clearBannerError,
  };
}

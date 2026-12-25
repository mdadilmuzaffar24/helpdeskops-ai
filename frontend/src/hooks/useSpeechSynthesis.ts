import { useCallback, useEffect, useState } from "react";

export type SpeechState = "idle" | "speaking" | "paused";

function cleanTextForSpeech(text: string): string {
  return text
    .replace(/\[S\d+\]/g, "")
    .replace(/\[REDACTED_[A-Z_]+\]/g, "redacted")
    .replace(/\*\*(.*?)\*\*/g, "$1")
    .replace(/`(.*?)`/g, "$1")
    .replace(/^[•\-*]\s+/gm, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function useSpeechSynthesis(opts: {
  enabled: boolean;
  voiceUri: string;
  rate: number;
}) {
  const isSupported = typeof window !== "undefined" && "speechSynthesis" in window;
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [speechState, setSpeechState] = useState<SpeechState>("idle");
  const [activeMessageId, setActiveMessageId] = useState<string | null>(null);
  const [blockedNotice, setBlockedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!isSupported) return;
    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      setVoices(list);
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, [isSupported]);

  const stop = useCallback(() => {
    if (!isSupported) return;
    window.speechSynthesis.cancel();
    setSpeechState("idle");
    setActiveMessageId(null);
  }, [isSupported]);

  const pause = useCallback(() => {
    if (!isSupported) return;
    window.speechSynthesis.pause();
    setSpeechState("paused");
  }, [isSupported]);

  const resume = useCallback(() => {
    if (!isSupported) return;
    window.speechSynthesis.resume();
    setSpeechState("speaking");
  }, [isSupported]);

  const speak = useCallback(
    (messageId: string, text: string, isAuto = false) => {
      if (!isSupported || !opts.enabled) return;
      const cleaned = cleanTextForSpeech(text);
      if (!cleaned) return;

      window.speechSynthesis.cancel();
      setBlockedNotice(null);

      const utterance = new SpeechSynthesisUtterance(cleaned);
      utterance.rate = Math.max(0.75, Math.min(1.5, opts.rate));
      if (opts.voiceUri) {
        const match = voices.find((v) => v.voiceURI === opts.voiceUri);
        if (match) utterance.voice = match;
      }

      utterance.onstart = () => {
        setActiveMessageId(messageId);
        setSpeechState("speaking");
      };
      utterance.onend = () => {
        setActiveMessageId(null);
        setSpeechState("idle");
      };
      utterance.onerror = (event) => {
        setActiveMessageId(null);
        setSpeechState("idle");
        if (isAuto && event.error === "not-allowed") {
          setBlockedNotice("Browser blocked automatic audio playback. Click Play Answer to listen.");
        }
      };

      try {
        window.speechSynthesis.speak(utterance);
      } catch {
        if (isAuto) {
          setBlockedNotice("Browser blocked automatic audio playback. Click Play Answer to listen.");
        }
      }
    },
    [isSupported, opts.enabled, opts.rate, opts.voiceUri, voices],
  );

  useEffect(() => {
    return () => {
      if (isSupported) {
        window.speechSynthesis.cancel();
      }
    };
  }, [isSupported]);

  return {
    isSupported,
    voices,
    speechState,
    activeMessageId,
    blockedNotice,
    clearBlockedNotice: () => setBlockedNotice(null),
    speak,
    pause,
    resume,
    stop,
  };
}

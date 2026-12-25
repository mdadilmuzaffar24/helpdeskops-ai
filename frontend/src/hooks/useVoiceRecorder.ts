import { useCallback, useEffect, useRef, useState } from "react";

export const MAX_RECORDING_SECONDS = 30;

export type RecorderState = "idle" | "requesting_permission" | "recording" | "error";

export interface RecordedAudio {
  blob: Blob;
  filename: string;
  durationSec: number;
}

function chooseMimeType(): { mimeType: string; ext: string } {
  const candidates = [
    { mimeType: "audio/webm;codecs=opus", ext: "webm" },
    { mimeType: "audio/webm", ext: "webm" },
    { mimeType: "audio/ogg;codecs=opus", ext: "ogg" },
    { mimeType: "audio/mp4", ext: "m4a" },
  ];
  if (typeof MediaRecorder === "undefined") {
    return { mimeType: "audio/webm", ext: "webm" };
  }
  for (const c of candidates) {
    if (MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: "", ext: "webm" };
}

export function useVoiceRecorder(onComplete: (audio: RecordedAudio) => void) {
  const [state, setState] = useState<RecorderState>("idle");
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [activeStream, setActiveStream] = useState<MediaStream | null>(null);

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const cancelledRef = useRef<boolean>(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const isSupported =
    typeof window !== "undefined" &&
    typeof navigator !== "undefined" &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== "undefined";

  const releaseResources = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setActiveStream(null);
    recorderRef.current = null;
    chunksRef.current = [];
  }, []);

  const stopRecording = useCallback(() => {
    if (recorderRef.current && recorderRef.current.state === "recording") {
      cancelledRef.current = false;
      recorderRef.current.stop();
    }
  }, []);

  const cancelRecording = useCallback(() => {
    cancelledRef.current = true;
    if (recorderRef.current && recorderRef.current.state === "recording") {
      recorderRef.current.stop();
    } else {
      releaseResources();
    }
    setElapsedSec(0);
    setState("idle");
    setError(null);
  }, [releaseResources]);

  const startRecording = useCallback(async () => {
    if (state === "recording" || state === "requesting_permission") return;
    if (!isSupported) {
      setError("Your browser does not support microphone recording (MediaRecorder). Please use Chrome, Edge, or Firefox, or type your question.");
      setState("error");
      return;
    }

    setError(null);
    setElapsedSec(0);
    cancelledRef.current = false;
    setState("requesting_permission");

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      const msg =
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "Microphone permission was denied. Enable microphone access in your browser settings or type your question."
          : "Unable to access your microphone. Please check your audio device.";
      setError(msg);
      setState("error");
      return;
    }

    streamRef.current = stream;
    setActiveStream(stream);
    const chosen = chooseMimeType();
    let recorder: MediaRecorder;
    try {
      recorder = chosen.mimeType
        ? new MediaRecorder(stream, { mimeType: chosen.mimeType })
        : new MediaRecorder(stream);
    } catch {
      releaseResources();
      setError("Failed to initialize audio recorder in this browser.");
      setState("error");
      return;
    }

    recorderRef.current = recorder;
    chunksRef.current = [];
    startTimeRef.current = Date.now();

    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };

    recorder.onstop = () => {
      const durationSec = Math.max(0.5, (Date.now() - startTimeRef.current) / 1000);
      const mime = recorder.mimeType || chosen.mimeType || "audio/webm";
      const blob = new Blob(chunksRef.current, { type: mime });
      const wasCancelled = cancelledRef.current;
      releaseResources();
      setElapsedSec(0);
      setState("idle");

      if (!wasCancelled && blob.size > 0) {
        onCompleteRef.current({
          blob,
          filename: `recording.${chosen.ext}`,
          durationSec,
        });
      }
    };

    recorder.start(250);
    setState("recording");

    timerRef.current = window.setInterval(() => {
      const sec = Math.floor((Date.now() - startTimeRef.current) / 1000);
      setElapsedSec(sec);
      if (sec >= MAX_RECORDING_SECONDS) {
        stopRecording();
      }
    }, 250);
  }, [isSupported, releaseResources, state, stopRecording]);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      if (recorderRef.current && recorderRef.current.state === "recording") {
        try {
          recorderRef.current.stop();
        } catch {
          // ignore cleanup errors
        }
      }
      releaseResources();
    };
  }, [releaseResources]);

  return {
    isSupported,
    state,
    elapsedSec,
    maxSeconds: MAX_RECORDING_SECONDS,
    activeStream,
    error,
    clearError: () => {
      setError(null);
      if (state === "error") setState("idle");
    },
    startRecording,
    stopRecording,
    cancelRecording,
  };
}

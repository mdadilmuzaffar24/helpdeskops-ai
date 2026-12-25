import { useEffect, useRef } from "react";

interface VoiceWaveformProps {
  /** Existing MediaRecorder MediaStream — never opens a second microphone stream. */
  stream: MediaStream | null;
  active: boolean;
  height?: number;
}

/**
 * Real-time microphone amplitude visualizer driven by Web Audio AnalyserNode
 * attached to the existing recording MediaStream. Draws directly onto <canvas>
 * inside requestAnimationFrame with zero per-frame React state updates.
 * Cleans up AudioContext, source node, analyser, and rAF loop completely on stop/unmount.
 */
export function VoiceWaveform({ stream, active, height = 32 }: VoiceWaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active || !stream) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    let audioCtx: AudioContext | null = null;
    let source: MediaStreamAudioSourceNode | null = null;
    let analyser: AnalyserNode | null = null;
    let rafId = 0;

    try {
      audioCtx = new AudioCtx();
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.72;
      source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);
    } catch {
      if (audioCtx) {
        void audioCtx.close().catch(() => {});
      }
      return;
    }

    const buffer = new Uint8Array(analyser.frequencyBinCount);
    const barCount = 24;

    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(120, Math.floor(rect.width));
      if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      if (analyser) {
        analyser.getByteFrequencyData(buffer);
      }

      const isDark = document.documentElement.classList.contains("dark");
      const gap = 3;
      const barWidth = Math.max(2, (width - gap * (barCount - 1)) / barCount);
      const midY = height / 2;

      for (let i = 0; i < barCount; i++) {
        // Sample lower/mid speech frequencies symmetrically
        const idx = Math.min(buffer.length - 1, Math.floor((i / barCount) * buffer.length * 0.75));
        const normalized = buffer[idx] / 255;
        const barHeight = Math.max(3, normalized * (height - 4));
        const x = i * (barWidth + gap);
        const y = midY - barHeight / 2;

        ctx.fillStyle = isDark ? "#818cf8" : "#6366f1";
        ctx.beginPath();
        if (typeof ctx.roundRect === "function") {
          ctx.roundRect(x, y, barWidth, barHeight, barWidth / 2);
        } else {
          ctx.rect(x, y, barWidth, barHeight);
        }
        ctx.fill();
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(draw);
    };

    rafId = window.requestAnimationFrame(draw);

    return () => {
      if (rafId) {
        window.cancelAnimationFrame(rafId);
      }
      try {
        source?.disconnect();
      } catch {
        // ignore disconnect errors
      }
      try {
        analyser?.disconnect();
      } catch {
        // ignore disconnect errors
      }
      if (audioCtx && audioCtx.state !== "closed") {
        void audioCtx.close().catch(() => {});
      }
    };
  }, [active, stream, height]);

  return (
    <canvas
      ref={canvasRef}
      style={{ height: `${height}px` }}
      className="w-full max-w-[200px] min-w-[96px]"
      aria-label="Live microphone audio waveform"
      role="img"
    />
  );
}

/**
 * Clearly symbolic equalizer indicating browser speech synthesis playback.
 * Not synchronized to synthesized audio waveform data.
 */
export function SpeakingIndicator() {
  return (
    <span
      className="inline-flex h-3.5 items-center gap-[2px]"
      aria-label="Speaking answer"
      role="img"
    >
      {[0, 1, 2, 3, 4].map((i) => (
        <span
          key={i}
          className="hd-speak-bar h-full w-[2.5px] rounded-full bg-indigo-500 dark:bg-indigo-400"
        />
      ))}
    </span>
  );
}

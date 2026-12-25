import { Moon, Server, Sparkles, Sun, Volume2 } from "lucide-react";
import { useEffect, useState } from "react";

import { useSpeechSynthesis } from "../hooks/useSpeechSynthesis";
import { api } from "../lib/api";
import type { AppPreferences } from "../lib/preferences";
import type { KnowledgeStatsResponse, PlatformInfoResponse } from "../types/api";

interface SettingsPageProps {
  preferences: AppPreferences;
  onUpdate: (next: AppPreferences) => void;
}

export function SettingsPage({ preferences, onUpdate }: SettingsPageProps) {
  const [info, setInfo] = useState<PlatformInfoResponse | null>(null);
  const [kStats, setKStats] = useState<KnowledgeStatsResponse | null>(null);

  const tts = useSpeechSynthesis({
    enabled: preferences.ttsEnabled,
    voiceUri: preferences.ttsVoiceUri,
    rate: preferences.ttsRate,
  });

  useEffect(() => {
    void Promise.allSettled([api.getInfo(), api.getKnowledgeStats()]).then(([iRes, kRes]) => {
      if (iRes.status === "fulfilled") setInfo(iRes.value);
      if (kRes.status === "fulfilled") setKStats(kRes.value);
    });
  }, []);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h2 className="text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
          Preferences &amp; Runtime
        </h2>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          All controls below apply immediately and persist locally in your browser.
        </p>
      </div>

      {/* Appearance */}
      <section className="hd-surface rounded-xl p-6">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Appearance</h3>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Switch between light and dark enterprise themes.
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          {(["light", "dark"] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={preferences.theme === mode}
              onClick={() => onUpdate({ ...preferences, theme: mode })}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-2 text-xs font-medium capitalize transition ${
                preferences.theme === mode
                  ? "border-indigo-600 bg-indigo-50 text-indigo-700 dark:border-indigo-500 dark:bg-indigo-950/60 dark:text-indigo-300"
                  : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700/70"
              }`}
            >
              {mode === "light" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              {mode} mode
            </button>
          ))}
        </div>
      </section>

      {/* Motion / Accessibility */}
      <section className="hd-surface rounded-xl p-6">
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Motion &amp; Accessibility
          </h3>
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Respects your operating system&apos;s <code className="font-mono">prefers-reduced-motion</code>{" "}
          setting automatically. Use this switch to force reduced motion inside HelpDeskOps AI.
        </p>
        <label className="mt-4 flex cursor-pointer items-center justify-between gap-4 text-xs">
          <div>
            <p className="font-medium text-slate-800 dark:text-slate-100">Reduce interface motion</p>
            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
              Disables page transitions, animated counters, and decorative motion.
            </p>
          </div>
          <input
            type="checkbox"
            checked={preferences.reducedMotion}
            onChange={(e) => onUpdate({ ...preferences, reducedMotion: e.target.checked })}
            className="h-4 w-4 cursor-pointer accent-indigo-600"
          />
        </label>
      </section>

      {/* Voice / TTS preferences */}
      <section className="hd-surface rounded-xl p-6">
        <div className="flex items-center gap-2">
          <Volume2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Browser Text-to-Speech (Web Speech API)
          </h3>
        </div>

        {!tts.isSupported ? (
          <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">
            This browser does not support Web Speech SpeechSynthesis.
          </p>
        ) : (
          <div className="mt-4 space-y-4 text-xs">
            <label className="flex cursor-pointer items-center justify-between gap-4">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Enable spoken answer playback
              </span>
              <input
                type="checkbox"
                checked={preferences.ttsEnabled}
                onChange={(e) => onUpdate({ ...preferences, ttsEnabled: e.target.checked })}
                className="h-4 w-4 cursor-pointer accent-indigo-600"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-4">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Auto-play answers for voice-originated questions
              </span>
              <input
                type="checkbox"
                checked={preferences.ttsAutoPlayVoice}
                disabled={!preferences.ttsEnabled}
                onChange={(e) => onUpdate({ ...preferences, ttsAutoPlayVoice: e.target.checked })}
                className="h-4 w-4 cursor-pointer accent-indigo-600 disabled:opacity-50"
              />
            </label>

            <label className="block font-medium text-slate-600 dark:text-slate-300">
              Voice Selection
              <select
                value={preferences.ttsVoiceUri}
                disabled={!preferences.ttsEnabled}
                onChange={(e) => onUpdate({ ...preferences, ttsVoiceUri: e.target.value })}
                className="mt-1.5 h-9 w-full rounded-lg border border-slate-300 bg-white px-3 text-xs text-slate-900 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              >
                <option value="">Browser Default Voice</option>
                {tts.voices.map((v) => (
                  <option key={v.voiceURI} value={v.voiceURI}>
                    {v.name} ({v.lang})
                  </option>
                ))}
              </select>
            </label>

            <label className="block font-medium text-slate-600 dark:text-slate-300">
              Speech Rate:{" "}
              <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                {preferences.ttsRate.toFixed(2)}x
              </span>
              <input
                type="range"
                min={0.75}
                max={1.5}
                step={0.05}
                disabled={!preferences.ttsEnabled}
                value={preferences.ttsRate}
                onChange={(e) =>
                  onUpdate({ ...preferences, ttsRate: parseFloat(e.target.value) })
                }
                className="mt-2 w-full accent-indigo-600"
              />
            </label>
          </div>
        )}
      </section>

      {/* Non-sensitive runtime metadata */}
      <section className="hd-surface rounded-xl p-6">
        <div className="flex items-center gap-2">
          <Server className="h-4 w-4 text-slate-600 dark:text-slate-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Application Runtime Information
          </h3>
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Non-sensitive metadata only. API keys and database credentials are never exposed.
        </p>

        <dl className="mt-4 grid gap-3 text-xs sm:grid-cols-2">
          <div className="hd-elevated rounded-lg p-3">
            <dt className="text-[11px] text-slate-500 dark:text-slate-400">Application</dt>
            <dd className="mt-1 font-medium text-slate-900 dark:text-white">
              {info ? `${info.name} v${info.version}` : "Loading…"}
            </dd>
          </div>
          <div className="hd-elevated rounded-lg p-3">
            <dt className="text-[11px] text-slate-500 dark:text-slate-400">Environment</dt>
            <dd className="mt-1 capitalize text-slate-900 dark:text-white">
              {info?.environment ?? "—"}
            </dd>
          </div>
          <div className="hd-elevated rounded-lg p-3">
            <dt className="text-[11px] text-slate-500 dark:text-slate-400">Embedding Model</dt>
            <dd className="mt-1 font-mono text-slate-900 dark:text-white">
              {kStats ? `${kStats.embedding_model} (${kStats.vector_dimension}-dim)` : "—"}
            </dd>
          </div>
          <div className="hd-elevated rounded-lg p-3">
            <dt className="text-[11px] text-slate-500 dark:text-slate-400">Configured LLM</dt>
            <dd className="mt-1 font-mono text-slate-900 dark:text-white">
              {kStats
                ? `${kStats.groq_model} (${kStats.groq_configured ? "configured" : "not set"})`
                : "—"}
            </dd>
          </div>
        </dl>
      </section>
    </div>
  );
}

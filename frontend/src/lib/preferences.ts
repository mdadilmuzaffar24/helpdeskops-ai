export type ThemeMode = "light" | "dark";

export interface AppPreferences {
  theme: ThemeMode;
  ttsEnabled: boolean;
  ttsAutoPlayVoice: boolean;
  ttsVoiceUri: string;
  ttsRate: number;
}

const STORAGE_KEY = "helpdeskops_preferences_v1";

export const DEFAULT_PREFERENCES: AppPreferences = {
  theme: "light",
  ttsEnabled: true,
  ttsAutoPlayVoice: true,
  ttsVoiceUri: "",
  ttsRate: 1.0,
};

export function loadPreferences(): AppPreferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<AppPreferences>;
    return {
      theme: parsed.theme === "dark" ? "dark" : "light",
      ttsEnabled: typeof parsed.ttsEnabled === "boolean" ? parsed.ttsEnabled : true,
      ttsAutoPlayVoice:
        typeof parsed.ttsAutoPlayVoice === "boolean" ? parsed.ttsAutoPlayVoice : true,
      ttsVoiceUri: typeof parsed.ttsVoiceUri === "string" ? parsed.ttsVoiceUri : "",
      ttsRate:
        typeof parsed.ttsRate === "number" && parsed.ttsRate >= 0.75 && parsed.ttsRate <= 1.5
          ? parsed.ttsRate
          : 1.0,
    };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: AppPreferences): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

export function applyTheme(theme: ThemeMode): void {
  const root = document.documentElement;
  if (theme === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }
}

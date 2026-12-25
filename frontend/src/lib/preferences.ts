export type ThemeMode = "light" | "dark";

export interface AppPreferences {
  theme: ThemeMode;
  ttsEnabled: boolean;
  ttsAutoPlayVoice: boolean;
  ttsVoiceUri: string;
  ttsRate: number;
  reducedMotion: boolean;
  sidebarCollapsed: boolean;
}

const STORAGE_KEY = "helpdeskops_preferences_v1";

export const DEFAULT_PREFERENCES: AppPreferences = {
  theme: "light",
  ttsEnabled: true,
  ttsAutoPlayVoice: true,
  ttsVoiceUri: "",
  ttsRate: 1.0,
  reducedMotion: false,
  sidebarCollapsed: false,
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
      reducedMotion: typeof parsed.reducedMotion === "boolean" ? parsed.reducedMotion : false,
      sidebarCollapsed:
        typeof parsed.sidebarCollapsed === "boolean" ? parsed.sidebarCollapsed : false,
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

export function applyThemeAndMotion(prefs: Pick<AppPreferences, "theme" | "reducedMotion">): void {
  const root = document.documentElement;
  if (prefs.theme === "dark") {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }
  if (prefs.reducedMotion) {
    root.classList.add("reduce-motion");
  } else {
    root.classList.remove("reduce-motion");
  }
}

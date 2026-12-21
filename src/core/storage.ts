import { DEFAULT_SETTINGS, type AppSettings, type HistorySession } from '../types/smartsight';

const SETTINGS_KEY = 'smartsight_settings_v1';
const HISTORY_KEY = 'smartsight_history_v1';
const MAX_SESSIONS = 25;
const MAX_ENTRIES_PER_SESSION = 300;

export function loadSettings(): AppSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      selectedMode: parsed.selectedMode ?? DEFAULT_SETTINGS.selectedMode,
      arduino: { ...DEFAULT_SETTINGS.arduino, ...(parsed.arduino ?? {}) },
      esp32: { ...DEFAULT_SETTINGS.esp32, ...(parsed.esp32 ?? {}) },
      verilog: { ...DEFAULT_SETTINGS.verilog, ...(parsed.verilog ?? {}) },
      voice: { ...DEFAULT_SETTINGS.voice, ...(parsed.voice ?? {}) },
      thresholds: { ...DEFAULT_SETTINGS.thresholds, ...(parsed.thresholds ?? {}) },
      theme: parsed.theme ?? DEFAULT_SETTINGS.theme,
      logOnlyObstacles: parsed.logOnlyObstacles ?? DEFAULT_SETTINGS.logOnlyObstacles,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage quota exceeded or unavailable; fail silently without crashing UI
  }
}

export function loadHistorySessions(): HistorySession[] {
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as HistorySession[];
  } catch {
    return [];
  }
}

export function saveHistorySessions(sessions: HistorySession[]): void {
  try {
    const trimmed = sessions.slice(0, MAX_SESSIONS).map((s) => ({
      ...s,
      entries: s.entries.slice(0, MAX_ENTRIES_PER_SESSION),
    }));
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage failures safely
  }
}

export function clearHistoryStorage(): void {
  try {
    window.localStorage.removeItem(HISTORY_KEY);
  } catch {
    // Ignore storage failures safely
  }
}

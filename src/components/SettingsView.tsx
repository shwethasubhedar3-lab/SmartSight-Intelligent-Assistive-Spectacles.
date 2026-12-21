import { useEffect, useState } from 'react';
import { Monitor, Moon, Sun, Volume2 } from 'lucide-react';
import { getAvailableVoices, isSpeechSupported } from '../core/voiceAssistant';
import type {
  AppSettings,
  AppView,
  ConnectionState,
  HardwareMode,
  ThemeMode,
} from '../types/smartsight';
import { HARDWARE_MODE_LABELS } from '../types/smartsight';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (updater: (prev: AppSettings) => AppSettings) => void;
  connectionState: ConnectionState;
  activeTransportLabel: string;
  onSelectMode: (mode: HardwareMode) => void;
  onTestVoice: () => void;
  onNavigate: (view: AppView) => void;
}

export function SettingsView({
  settings,
  onUpdateSettings,
  connectionState,
  activeTransportLabel,
  onSelectMode,
  onTestVoice,
  onNavigate,
}: SettingsViewProps) {
  const speechOk = isSpeechSupported();
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);

  useEffect(() => {
    if (!speechOk) return;
    const load = () => setVoices(getAvailableVoices());
    load();
    window.speechSynthesis.addEventListener?.('voiceschanged', load);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', load);
    };
  }, [speechOk]);

  const themeOptions: Array<{ id: ThemeMode; label: string; icon: typeof Sun }> = [
    { id: 'light', label: 'Light', icon: Sun },
    { id: 'dark', label: 'Dark', icon: Moon },
    { id: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Settings
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Configure hardware defaults, voice assistance, alert thresholds, and display theme.
        </p>
      </div>

      {/* Device selection & connection summary */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Device & Connection Status
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('connections')}
            className="text-sm font-medium text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
          >
            Open Connection Settings
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(['arduino', 'esp32', 'verilog'] as HardwareMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => onSelectMode(mode)}
              className={`px-4 py-3 rounded-lg border text-sm font-medium transition-colors min-h-[44px] cursor-pointer ${
                settings.selectedMode === mode
                  ? 'border-sky-600 dark:border-sky-500 bg-sky-50 dark:bg-sky-950/40 text-sky-900 dark:text-sky-200'
                  : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              {HARDWARE_MODE_LABELS[mode]}
            </button>
          ))}
        </div>

        <div className="pt-2 text-xs text-slate-600 dark:text-slate-400 space-y-1">
          <div>
            Current transport:{' '}
            <span className="font-medium text-slate-900 dark:text-slate-100">
              {activeTransportLabel}
            </span>
          </div>
          <div>
            Status:{' '}
            <span className="font-medium capitalize text-slate-900 dark:text-slate-100">
              {connectionState}
            </span>
          </div>
        </div>
      </section>

      {/* Voice Assistance */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Voice Assistance
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {speechOk
                ? 'Uses built-in browser text-to-speech with zero paid APIs.'
                : 'Text-to-speech is not supported in this browser.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onTestVoice}
            disabled={!speechOk}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 min-h-[44px] cursor-pointer"
          >
            <Volume2 className="w-4 h-4" />
            Test Voice Alert
          </button>
        </div>

        <div className="space-y-4">
          <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-800 dark:text-slate-200 cursor-pointer min-h-[40px]">
            <input
              type="checkbox"
              checked={settings.voice.enabled}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  voice: { ...prev.voice, enabled: e.target.checked },
                }))
              }
              className="w-4 h-4 accent-sky-600"
            />
            Enable spoken obstacle alerts
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <div className="flex items-center justify-between text-sm mb-1.5">
                <label htmlFor="voice-rate" className="text-slate-700 dark:text-slate-300">
                  Speech rate
                </label>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {settings.voice.rate.toFixed(1)}×
                </span>
              </div>
              <input
                id="voice-rate"
                type="range"
                min={0.6}
                max={1.8}
                step={0.1}
                value={settings.voice.rate}
                onChange={(e) =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    voice: { ...prev.voice, rate: Number(e.target.value) },
                  }))
                }
                className="w-full accent-sky-600"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-sm mb-1.5">
                <label htmlFor="voice-vol" className="text-slate-700 dark:text-slate-300">
                  Volume
                </label>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {Math.round(settings.voice.volume * 100)}%
                </span>
              </div>
              <input
                id="voice-vol"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.voice.volume}
                onChange={(e) =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    voice: { ...prev.voice, volume: Number(e.target.value) },
                  }))
                }
                className="w-full accent-sky-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {voices.length > 0 && (
              <div>
                <label
                  htmlFor="voice-picker"
                  className="block text-sm text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Voice
                </label>
                <select
                  id="voice-picker"
                  value={settings.voice.voiceURI}
                  onChange={(e) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      voice: { ...prev.voice, voiceURI: e.target.value },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 min-h-[44px]"
                >
                  <option value="">System default</option>
                  {voices.map((v) => (
                    <option key={v.voiceURI} value={v.voiceURI}>
                      {v.name} ({v.lang})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label
                htmlFor="voice-cooldown"
                className="block text-sm text-slate-700 dark:text-slate-300 mb-1.5"
              >
                Repeat alert cooldown (seconds)
              </label>
              <input
                id="voice-cooldown"
                type="number"
                min={2}
                max={60}
                value={settings.voice.repeatCooldownSec}
                onChange={(e) =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    voice: {
                      ...prev.voice,
                      repeatCooldownSec: Math.max(2, Number(e.target.value)),
                    },
                  }))
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 min-h-[44px]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer min-h-[40px]">
              <input
                type="checkbox"
                checked={settings.voice.announceClear}
                onChange={(e) =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    voice: { ...prev.voice, announceClear: e.target.checked },
                  }))
                }
                className="w-4 h-4 accent-sky-600"
              />
              Announce when path becomes clear
            </label>
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer min-h-[40px]">
              <input
                type="checkbox"
                checked={settings.voice.highPriorityInterrupt}
                onChange={(e) =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    voice: { ...prev.voice, highPriorityInterrupt: e.target.checked },
                  }))
                }
                className="w-4 h-4 accent-sky-600"
              />
              Interrupt speech for High alerts
            </label>
          </div>
        </div>
      </section>

      {/* Alert Thresholds */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Alert Preferences
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="thresh-high"
              className="block text-sm text-slate-700 dark:text-slate-300 mb-1.5"
            >
              High alert threshold (cm)
            </label>
            <input
              id="thresh-high"
              type="number"
              min={10}
              max={200}
              value={settings.thresholds.highCm}
              onChange={(e) =>
                onUpdateSettings((prev) => {
                  const highCm = Math.max(10, Number(e.target.value));
                  return {
                    ...prev,
                    thresholds: {
                      ...prev.thresholds,
                      highCm,
                      mediumCm: Math.max(highCm + 10, prev.thresholds.mediumCm),
                    },
                  };
                })
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 min-h-[44px]"
            />
          </div>

          <div>
            <label
              htmlFor="thresh-med"
              className="block text-sm text-slate-700 dark:text-slate-300 mb-1.5"
            >
              Medium alert threshold (cm)
            </label>
            <input
              id="thresh-med"
              type="number"
              min={20}
              max={400}
              value={settings.thresholds.mediumCm}
              onChange={(e) =>
                onUpdateSettings((prev) => {
                  const mediumCm = Math.max(
                    prev.thresholds.highCm + 10,
                    Number(e.target.value)
                  );
                  return {
                    ...prev,
                    thresholds: { ...prev.thresholds, mediumCm },
                  };
                })
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 min-h-[44px]"
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer min-h-[40px]">
          <input
            type="checkbox"
            checked={settings.logOnlyObstacles}
            onChange={(e) =>
              onUpdateSettings((prev) => ({
                ...prev,
                logOnlyObstacles: e.target.checked,
              }))
            }
            className="w-4 h-4 accent-sky-600"
          />
          Record only obstacle events in history (skip clear-path entries)
        </label>
      </section>

      {/* Theme */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Appearance
        </h2>
        <div className="grid grid-cols-3 gap-3 max-w-md">
          {themeOptions.map((opt) => {
            const Icon = opt.icon;
            const active = settings.theme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() =>
                  onUpdateSettings((prev) => ({ ...prev, theme: opt.id }))
                }
                aria-pressed={active}
                className={`flex items-center justify-center gap-2 px-4 py-3 rounded-lg border text-sm font-medium transition-colors min-h-[44px] cursor-pointer ${
                  active
                    ? 'border-sky-600 dark:border-sky-500 bg-sky-50 dark:bg-sky-950/40 text-sky-900 dark:text-sky-200'
                    : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                }`}
              >
                <Icon className="w-4 h-4" />
                {opt.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Application Information */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-2 text-sm text-slate-600 dark:text-slate-400">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Application Information
        </h2>
        <p className="text-slate-800 dark:text-slate-200 font-medium">
          SmartSight – Intelligent Assistive Spectacles
        </p>
        <p>
          Unified software companion for Arduino Uno, ESP32, and Verilog implementations.
          All preferences and obstacle history are stored locally in your browser with no
          external servers, passwords, or paid services required.
        </p>
      </section>
    </div>
  );
}

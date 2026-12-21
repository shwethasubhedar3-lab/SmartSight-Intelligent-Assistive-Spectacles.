import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArduinoAdapter } from '../adapters/arduinoAdapter';
import { Esp32Adapter } from '../adapters/esp32Adapter';
import { VerilogAdapter } from '../adapters/verilogAdapter';
import {
  deriveAlertLevel,
  deriveDirection,
  deriveStatus,
  normalizeObjectPacket,
} from '../core/dataProcessor';
import {
  clearHistoryStorage,
  loadHistorySessions,
  loadSettings,
  saveHistorySessions,
  saveSettings,
} from '../core/storage';
import { VoiceAssistant } from '../core/voiceAssistant';
import type {
  AdapterError,
  AlertLevel,
  AppSettings,
  ConnectionState,
  DataSource,
  HardwareMode,
  HistoryEntry,
  HistorySession,
  ProcessedReading,
} from '../types/smartsight';

function createId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export interface DemoInput {
  leftDistance: number | null;
  rightDistance: number | null;
  frontDistance: number | null;
  alertOverride?: AlertLevel | null;
}

export function useSmartSight() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [sessions, setSessions] = useState<HistorySession[]>(() => loadHistorySessions());
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);

  const [connectionState, setConnectionState] = useState<ConnectionState>('disconnected');
  const [statusMessage, setStatusMessage] = useState<string>('No device connected.');
  const [lastError, setLastError] = useState<AdapterError | null>(null);
  const [demoActive, setDemoActive] = useState<boolean>(false);
  const [latestReading, setLatestReading] = useState<ProcessedReading | null>(null);
  const [lastAnnouncement, setLastAnnouncement] = useState<string | null>(null);
  const [isMonitoring, setIsMonitoring] = useState<boolean>(true);

  const voiceRef = useRef<VoiceAssistant>(new VoiceAssistant());
  const settingsRef = useRef<AppSettings>(settings);
  const activeSessionRef = useRef<string | null>(activeSessionId);
  const monitoringRef = useRef<boolean>(isMonitoring);
  const lastLoggedKeyRef = useRef<string>('');
  const lastLoggedTimeRef = useRef<number>(0);

  settingsRef.current = settings;
  activeSessionRef.current = activeSessionId;
  monitoringRef.current = isMonitoring;

  // Apply theme cleanly to document.documentElement
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const prefersDark =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      const shouldBeDark =
        settings.theme === 'dark' || (settings.theme === 'system' && prefersDark);
      root.classList.toggle('dark', shouldBeDark);
    };
    apply();

    if (settings.theme === 'system' && typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      mq.addEventListener('change', apply);
      return () => mq.removeEventListener('change', apply);
    }
  }, [settings.theme]);

  // Persist settings
  useEffect(() => {
    saveSettings(settings);
  }, [settings]);

  // Persist history sessions
  useEffect(() => {
    saveHistorySessions(sessions);
  }, [sessions]);

  const ensureSession = useCallback(
    (mode: HardwareMode, source: DataSource): string => {
      const existingId = activeSessionRef.current;
      if (existingId) {
        const found = sessions.find(
          (s) => s.id === existingId && s.hardwareMode === mode && s.dataSource === source && !s.endedAt
        );
        if (found) return existingId;
      }
      const newId = createId('session');
      const newSession: HistorySession = {
        id: newId,
        startedAt: new Date().toISOString(),
        endedAt: null,
        hardwareMode: mode,
        dataSource: source,
        entries: [],
      };
      activeSessionRef.current = newId;
      setActiveSessionId(newId);
      setSessions((prev) => [newSession, ...prev]);
      return newId;
    },
    [sessions]
  );

  const closeActiveSession = useCallback(() => {
    const currentId = activeSessionRef.current;
    if (!currentId) return;
    setSessions((prev) =>
      prev.map((s) =>
        s.id === currentId && !s.endedAt ? { ...s, endedAt: new Date().toISOString() } : s
      )
    );
    activeSessionRef.current = null;
    setActiveSessionId(null);
  }, []);

  const recordReading = useCallback(
    (reading: ProcessedReading) => {
      if (!monitoringRef.current) return;

      setLatestReading(reading);
      setLastError(null);

      // Voice announcement with deduplication
      const isSimulated = reading.dataSource === 'simulation';
      const spoken = voiceRef.current.announcePacket(
        reading.packet,
        settingsRef.current.voice,
        isSimulated
      );
      if (spoken) {
        setLastAnnouncement(spoken);
      }

      // Log into obstacle history (avoid flooding with identical consecutive ticks)
      const { packet } = reading;
      if (settingsRef.current.logOnlyObstacles && packet.status !== 'OBSTACLE') {
        return;
      }

      const dedupeKey = `${reading.hardwareMode}|${reading.dataSource}|${packet.direction}|${packet.alert_level}|${packet.left_distance}|${packet.right_distance}|${packet.front_distance}`;
      const now = Date.now();
      if (dedupeKey === lastLoggedKeyRef.current && now - lastLoggedTimeRef.current < 2500) {
        return;
      }
      lastLoggedKeyRef.current = dedupeKey;
      lastLoggedTimeRef.current = now;

      const sessionId = activeSessionRef.current ?? createId('session');
      const entry: HistoryEntry = {
        id: createId('evt'),
        timestamp: packet.timestamp,
        direction: packet.direction,
        leftDistance: packet.left_distance,
        rightDistance: packet.right_distance,
        frontDistance: packet.front_distance,
        alertLevel: packet.alert_level,
        status: packet.status,
        hardwareMode: reading.hardwareMode,
        dataSource: reading.dataSource,
        transportLabel: reading.transportLabel,
      };

      setSessions((prev) => {
        const idx = prev.findIndex((s) => s.id === sessionId && !s.endedAt);
        if (idx === -1) {
          activeSessionRef.current = sessionId;
          setActiveSessionId(sessionId);
          const fresh: HistorySession = {
            id: sessionId,
            startedAt: packet.timestamp,
            endedAt: null,
            hardwareMode: reading.hardwareMode,
            dataSource: reading.dataSource,
            entries: [entry],
          };
          return [fresh, ...prev];
        }
        const updated = [...prev];
        updated[idx] = {
          ...updated[idx],
          entries: [entry, ...updated[idx].entries],
        };
        return updated;
      });
    },
    []
  );

  // Instantiate hardware adapters once and update their configs when settings change
  const adaptersRef = useRef<{
    arduino: ArduinoAdapter;
    esp32: Esp32Adapter;
    verilog: VerilogAdapter;
  } | null>(null);

  if (!adaptersRef.current) {
    const callbacks = {
      onReading: (reading: ProcessedReading) => {
        recordReading(reading);
      },
      onStatusChange: (state: ConnectionState, message?: string) => {
        setConnectionState(state);
        if (message) setStatusMessage(message);
        if (state === 'disconnected') {
          closeActiveSession();
        }
      },
      onError: (err: AdapterError) => {
        setLastError(err);
      },
    };
    adaptersRef.current = {
      arduino: new ArduinoAdapter(settings.arduino, settings.thresholds, callbacks),
      esp32: new Esp32Adapter(settings.esp32, settings.thresholds, callbacks),
      verilog: new VerilogAdapter(settings.verilog, settings.thresholds, callbacks),
    };
  }

  useEffect(() => {
    const adapters = adaptersRef.current;
    if (!adapters) return;
    adapters.arduino.updateConfig(settings.arduino, settings.thresholds);
    adapters.esp32.updateConfig(settings.esp32, settings.thresholds);
    adapters.verilog.updateConfig(settings.verilog, settings.thresholds);
  }, [settings]);

  // Clean up hardware sockets/serial streams on unmount
  useEffect(() => {
    return () => {
      const adapters = adaptersRef.current;
      if (!adapters) return;
      void adapters.arduino.disconnect();
      void adapters.esp32.disconnect();
      void adapters.verilog.disconnect();
      voiceRef.current.stop();
    };
  }, []);

  const getActiveAdapter = useCallback((mode: HardwareMode) => {
    return adaptersRef.current![mode];
  }, []);

  const selectMode = useCallback(
    async (mode: HardwareMode) => {
      if (mode === settingsRef.current.selectedMode) return;
      const currentAdapter = getActiveAdapter(settingsRef.current.selectedMode);
      if (currentAdapter.getStatus() !== 'disconnected') {
        await currentAdapter.disconnect();
      }
      setDemoActive(false);
      setLatestReading(null);
      setLastError(null);
      setConnectionState('disconnected');
      setStatusMessage('Ready to connect.');
      voiceRef.current.resetDeduplication();
      closeActiveSession();
      setSettings((prev) => ({ ...prev, selectedMode: mode }));
    },
    [closeActiveSession, getActiveAdapter]
  );

  const connectActive = useCallback(async () => {
    setDemoActive(false);
    setLastError(null);
    voiceRef.current.resetDeduplication();
    const adapter = getActiveAdapter(settingsRef.current.selectedMode);
    await adapter.connect();
  }, [getActiveAdapter]);

  const disconnectActive = useCallback(async () => {
    const adapter = getActiveAdapter(settingsRef.current.selectedMode);
    await adapter.disconnect();
    setDemoActive(false);
    closeActiveSession();
  }, [closeActiveSession, getActiveAdapter]);

  const sendVerilogBridgeLine = useCallback(
    (rawLine: string, explicitSource?: DataSource): boolean => {
      setDemoActive(false);
      const adapter = adaptersRef.current!.verilog;
      const ok = adapter.submitBridgeOutput(rawLine, explicitSource);
      return ok;
    },
    []
  );

  const sendDemoReading = useCallback(
    (input: DemoInput) => {
      const mode = settingsRef.current.selectedMode;
      const thresholds = settingsRef.current.thresholds;
      const direction = deriveDirection(
        input.leftDistance,
        input.rightDistance,
        input.frontDistance,
        thresholds
      );
      const derivedAlert = deriveAlertLevel(
        input.leftDistance,
        input.rightDistance,
        input.frontDistance,
        thresholds
      );
      const alert_level = input.alertOverride ?? derivedAlert;
      const status = deriveStatus(
        input.leftDistance,
        input.rightDistance,
        input.frontDistance,
        direction
      );

      const normalized = normalizeObjectPacket(
        {
          device: 'SMART_SPECTACLES',
          left_distance: input.leftDistance,
          right_distance: input.rightDistance,
          front_distance: input.frontDistance,
          direction,
          alert_level,
          status,
          timestamp: new Date().toISOString(),
        },
        thresholds
      );

      if (!normalized.ok) {
        setLastError({
          code: 'INVALID_DATA',
          message: normalized.error,
          timestamp: new Date().toISOString(),
        });
        return;
      }

      if (!demoActive) {
        setDemoActive(true);
        ensureSession(mode, 'simulation');
      }

      recordReading({
        packet: normalized.packet,
        hardwareMode: mode,
        dataSource: 'simulation',
        transportLabel: 'Demonstration Mode (Simulated)',
      });
    },
    [demoActive, ensureSession, recordReading]
  );

  const stopDemoMode = useCallback(() => {
    setDemoActive(false);
    setLatestReading(null);
    voiceRef.current.stop();
    voiceRef.current.resetDeduplication();
    closeActiveSession();
  }, [closeActiveSession]);

  const repeatLastAnnouncement = useCallback(() => {
    if (!latestReading) return;
    const isSimulated = latestReading.dataSource === 'simulation';
    const msg = voiceRef.current.announcePacket(
      latestReading.packet,
      settingsRef.current.voice,
      isSimulated,
      true
    );
    if (msg) setLastAnnouncement(msg);
  }, [latestReading]);

  const speakTestVoice = useCallback(() => {
    const sampleText =
      'SmartSight voice assistance is active. Obstacle detected on your left, 60 centimeters.';
    voiceRef.current.speakText(sampleText, settingsRef.current.voice, true);
    setLastAnnouncement(sampleText);
  }, []);

  const updateSettings = useCallback((updater: (prev: AppSettings) => AppSettings) => {
    setSettings((prev) => updater(prev));
  }, []);

  const clearSessionHistory = useCallback((sessionId: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    if (activeSessionRef.current === sessionId) {
      activeSessionRef.current = null;
      setActiveSessionId(null);
    }
  }, []);

  const clearAllHistory = useCallback(() => {
    setSessions([]);
    activeSessionRef.current = null;
    setActiveSessionId(null);
    lastLoggedKeyRef.current = '';
    clearHistoryStorage();
  }, []);

  const clearError = useCallback(() => setLastError(null), []);

  const activeTransportLabel = useMemo(() => {
    if (demoActive) return 'Demonstration Mode (Simulated)';
    return getActiveAdapter(settings.selectedMode).getTransportLabel();
  }, [demoActive, getActiveAdapter, settings.selectedMode, settings.arduino, settings.esp32, settings.verilog]);

  return {
    settings,
    updateSettings,
    sessions,
    activeSessionId,
    connectionState,
    statusMessage,
    lastError,
    clearError,
    demoActive,
    latestReading,
    lastAnnouncement,
    isMonitoring,
    setIsMonitoring,
    activeTransportLabel,
    selectMode,
    connectActive,
    disconnectActive,
    sendVerilogBridgeLine,
    sendDemoReading,
    stopDemoMode,
    repeatLastAnnouncement,
    speakTestVoice,
    clearSessionHistory,
    clearAllHistory,
  };
}

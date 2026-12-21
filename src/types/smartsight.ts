export type HardwareMode = 'arduino' | 'esp32' | 'verilog';

export type DataSource = 'hardware' | 'simulation' | 'fpga_hardware';

export type Direction = 'LEFT' | 'RIGHT' | 'FRONT' | 'BOTH' | 'CLEAR';

export type AlertLevel = 'LOW' | 'MEDIUM' | 'HIGH';

export type ObstacleStatus = 'OBSTACLE' | 'CLEAR' | 'UNKNOWN';

export type ConnectionState =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'error';

export type AppView = 'dashboard' | 'connections' | 'demo' | 'history' | 'settings';

export type ThemeMode = 'light' | 'dark' | 'system';

/**
 * Common normalized data packet shared across Arduino Uno, ESP32, Verilog,
 * and Demonstration Mode. Missing sensor values are always represented as null
 * (never coerced to zero).
 */
export interface SmartSightPacket {
  device: 'SMART_SPECTACLES';
  left_distance: number | null;
  right_distance: number | null;
  front_distance: number | null;
  direction: Direction;
  alert_level: AlertLevel;
  status: ObstacleStatus;
  timestamp: string;
}

/**
 * Enriched reading carrying provenance metadata for UI & history logging.
 */
export interface ProcessedReading {
  packet: SmartSightPacket;
  hardwareMode: HardwareMode;
  dataSource: DataSource;
  transportLabel: string;
  rawInput?: string;
}

export interface AlertThresholds {
  highCm: number;
  mediumCm: number;
  maxValidCm: number;
}

export type ArduinoTransport = 'usb_serial' | 'hc05_bridge';

export interface ArduinoSettings {
  transport: ArduinoTransport;
  baudRate: number;
  bridgeWsUrl: string;
}

export type Esp32Protocol = 'websocket' | 'http';

export interface Esp32Settings {
  host: string;
  port: number;
  protocol: Esp32Protocol;
  path: string;
  pollIntervalMs: number;
  timeoutMs: number;
  autoReconnect: boolean;
  useTls: boolean;
}

export type VerilogBridgeMode = 'simulation_ws' | 'fpga_ws' | 'manual_bridge';

export interface VerilogSettings {
  bridgeMode: VerilogBridgeMode;
  wsUrl: string;
  timeoutMs: number;
}

export interface VoiceSettings {
  enabled: boolean;
  rate: number;
  volume: number;
  voiceURI: string;
  announceClear: boolean;
  repeatCooldownSec: number;
  highPriorityInterrupt: boolean;
}

export interface AppSettings {
  selectedMode: HardwareMode;
  arduino: ArduinoSettings;
  esp32: Esp32Settings;
  verilog: VerilogSettings;
  voice: VoiceSettings;
  thresholds: AlertThresholds;
  theme: ThemeMode;
  logOnlyObstacles: boolean;
}

export interface HistoryEntry {
  id: string;
  timestamp: string;
  direction: Direction;
  leftDistance: number | null;
  rightDistance: number | null;
  frontDistance: number | null;
  alertLevel: AlertLevel;
  status: ObstacleStatus;
  hardwareMode: HardwareMode;
  dataSource: DataSource;
  transportLabel: string;
}

export interface HistorySession {
  id: string;
  startedAt: string;
  endedAt: string | null;
  hardwareMode: HardwareMode;
  dataSource: DataSource;
  entries: HistoryEntry[];
}

export interface AdapterError {
  code:
    | 'UNSUPPORTED_BROWSER'
    | 'USER_CANCELLED'
    | 'CONNECTION_FAILED'
    | 'TIMEOUT'
    | 'INVALID_DATA'
    | 'BRIDGE_UNAVAILABLE'
    | 'DISCONNECTED'
    | 'MIXED_CONTENT'
    | 'INVALID_CONFIG';
  message: string;
  details?: string;
  timestamp: string;
}

export const HARDWARE_MODE_LABELS: Record<HardwareMode, string> = {
  arduino: 'Arduino Uno',
  esp32: 'ESP32',
  verilog: 'Verilog',
};

export const DIRECTION_LABELS: Record<Direction, string> = {
  LEFT: 'Left',
  RIGHT: 'Right',
  FRONT: 'Front',
  BOTH: 'Both Sides',
  CLEAR: 'Clear Path',
};

export const ALERT_LEVEL_LABELS: Record<AlertLevel, string> = {
  LOW: 'Low',
  MEDIUM: 'Medium',
  HIGH: 'High',
};

export const DEFAULT_SETTINGS: AppSettings = {
  selectedMode: 'esp32',
  arduino: {
    transport: 'usb_serial',
    baudRate: 9600,
    bridgeWsUrl: 'ws://127.0.0.1:8765',
  },
  esp32: {
    host: '192.168.4.1',
    port: 81,
    protocol: 'websocket',
    path: '/',
    pollIntervalMs: 500,
    timeoutMs: 4000,
    autoReconnect: true,
    useTls: false,
  },
  verilog: {
    bridgeMode: 'simulation_ws',
    wsUrl: 'ws://127.0.0.1:8766',
    timeoutMs: 4000,
  },
  voice: {
    enabled: true,
    rate: 1.0,
    volume: 0.9,
    voiceURI: '',
    announceClear: true,
    repeatCooldownSec: 8,
    highPriorityInterrupt: true,
  },
  thresholds: {
    highCm: 50,
    mediumCm: 120,
    maxValidCm: 450,
  },
  theme: 'light',
  logOnlyObstacles: false,
};

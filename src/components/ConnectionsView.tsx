import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Cpu,
  FlaskConical,
  Info,
  Plug,
  Radio,
  RotateCcw,
  Terminal,
  Usb,
  Wifi,
} from 'lucide-react';
import {
  isNativeBluetoothBridgeAvailable,
  isWebSerialSupported,
} from '../adapters/arduinoAdapter';
import { buildEsp32Endpoint, validateEsp32Settings } from '../adapters/esp32Adapter';
import type {
  AdapterError,
  AppSettings,
  ConnectionState,
  DataSource,
  HardwareMode,
} from '../types/smartsight';
import { HARDWARE_MODE_LABELS } from '../types/smartsight';

interface ConnectionsViewProps {
  settings: AppSettings;
  onUpdateSettings: (updater: (prev: AppSettings) => AppSettings) => void;
  connectionState: ConnectionState;
  statusMessage: string;
  lastError: AdapterError | null;
  onClearError: () => void;
  onSelectMode: (mode: HardwareMode) => void;
  onConnect: () => void;
  onDisconnect: () => void;
  onSendVerilogLine: (rawLine: string, explicitSource?: DataSource) => boolean;
}

const ARDUINO_SKETCH = `// Arduino Uno + HC-05 / USB Serial Example
// Output either JSON or key-value pairs at 9600 baud:
void sendReading(int leftCm, int rightCm) {
  String dir = "CLEAR";
  String alert = "LOW";
  if (leftCm <= 50 && rightCm <= 50) { dir = "BOTH"; alert = "HIGH"; }
  else if (leftCm <= 50) { dir = "LEFT"; alert = "HIGH"; }
  else if (rightCm <= 50) { dir = "RIGHT"; alert = "HIGH"; }
  else if (leftCm <= 120) { dir = "LEFT"; alert = "MEDIUM"; }
  else if (rightCm <= 120) { dir = "RIGHT"; alert = "MEDIUM"; }

  String status = (dir == "CLEAR") ? "CLEAR" : "OBSTACLE";
  Serial.print("{\\"device\\":\\"SMART_SPECTACLES\\",");
  Serial.print("\\"left_distance\\":"); Serial.print(leftCm >= 0 ? String(leftCm) : "null");
  Serial.print(",\\"right_distance\\":"); Serial.print(rightCm >= 0 ? String(rightCm) : "null");
  Serial.print(",\\"front_distance\\":null,\\"direction\\":\\""); Serial.print(dir);
  Serial.print("\\",\\"alert_level\\":\\""); Serial.print(alert);
  Serial.print("\\",\\"status\\":\\""); Serial.print(status);
  Serial.println("\\"}");
}`;

const ESP32_PAYLOAD = `{
  "device": "SMART_SPECTACLES",
  "left_distance": 80,
  "right_distance": 35,
  "front_distance": 115,
  "direction": "RIGHT",
  "alert_level": "HIGH",
  "status": "OBSTACLE",
  "timestamp": "2026-12-21T12:00:00Z"
}`;

const VERILOG_BRIDGE_EXAMPLE = `// Verilog testbench $display output format:
$display("LEFT=%0d RIGHT=%0d FRONT=NA DIR=%s ALERT=%s",
         left_dist, right_dist, dir_str, alert_str);

// Or pipe stdout into a local WebSocket server on ws://127.0.0.1:8766
// Example line accepted by SmartSight:
LEFT=80 RIGHT=35 FRONT=null DIR=RIGHT ALERT=HIGH`;

export function ConnectionsView({
  settings,
  onUpdateSettings,
  connectionState,
  statusMessage,
  lastError,
  onClearError,
  onSelectMode,
  onConnect,
  onDisconnect,
  onSendVerilogLine,
}: ConnectionsViewProps) {
  const [verilogInput, setVerilogInput] = useState(
    'LEFT=80 RIGHT=35 FRONT=null DIR=RIGHT ALERT=HIGH'
  );
  const [verilogInputSource, setVerilogInputSource] = useState<DataSource>('simulation');
  const [verilogFeedback, setVerilogFeedback] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const serialSupported = isWebSerialSupported();
  const nativeBtAvailable = isNativeBluetoothBridgeAvailable();
  const esp32ConfigError = validateEsp32Settings(settings.esp32);
  const esp32Endpoint = buildEsp32Endpoint(settings.esp32);

  const isConnected = connectionState === 'connected';
  const isBusy = connectionState === 'connecting' || connectionState === 'reconnecting';

  const copySnippet = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard unavailable in restricted contexts
    }
  };

  const handleVerilogSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = onSendVerilogLine(verilogInput, verilogInputSource);
    setVerilogFeedback(
      ok
        ? verilogInputSource === 'fpga_hardware'
          ? 'Line parsed and sent to dashboard as FPGA hardware bridge data.'
          : 'Line parsed and sent to dashboard as SIMULATED testbench data.'
        : 'Could not parse input. Check the error banner above.'
    );
  };

  const modes: Array<{
    id: HardwareMode;
    title: string;
    subtitle: string;
    icon: typeof Cpu;
  }> = [
    {
      id: 'arduino',
      title: 'Arduino Uno',
      subtitle: 'USB Serial or HC-05 Bluetooth SPP bridge',
      icon: Usb,
    },
    {
      id: 'esp32',
      title: 'ESP32',
      subtitle: 'Wi-Fi WebSocket or HTTP JSON polling',
      icon: Wifi,
    },
    {
      id: 'verilog',
      title: 'Verilog',
      subtitle: 'Simulation testbench or FPGA software bridge',
      icon: Cpu,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Hardware Connections
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Select one hardware implementation and configure its real communication channel.
          All three modes feed the same normalized dashboard format.
        </p>
      </div>

      {/* Mode Selector */}
      <div
        role="tablist"
        aria-label="Hardware implementations"
        className="grid grid-cols-1 md:grid-cols-3 gap-3"
      >
        {modes.map((m) => {
          const Icon = m.icon;
          const active = settings.selectedMode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => onSelectMode(m.id)}
              className={`text-left p-4 rounded-xl border transition-colors min-h-[44px] cursor-pointer ${
                active
                  ? 'border-sky-600 dark:border-sky-500 bg-sky-50/70 dark:bg-sky-950/40'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <Icon
                  className={`w-5 h-5 ${
                    active
                      ? 'text-sky-600 dark:text-sky-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                />
                {active && (
                  <span className="text-xs font-semibold text-sky-700 dark:text-sky-300">
                    Selected
                  </span>
                )}
              </div>
              <div className="mt-3 font-display font-semibold text-base text-slate-900 dark:text-slate-100">
                {m.title}
              </div>
              <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                {m.subtitle}
              </div>
            </button>
          );
        })}
      </div>

      {/* Connection Status & Primary Controls */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {HARDWARE_MODE_LABELS[settings.selectedMode]} status
          </div>
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
            {connectionState === 'connected' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            ) : connectionState === 'error' ? (
              <AlertTriangle className="w-4 h-4 text-red-600 dark:text-red-400" />
            ) : connectionState === 'reconnecting' ? (
              <RotateCcw className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            ) : (
              <Plug className="w-4 h-4 text-slate-500 dark:text-slate-400" />
            )}
            <span className="capitalize">{connectionState}</span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">{statusMessage}</p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {isConnected || isBusy ? (
            <button
              type="button"
              onClick={onDisconnect}
              className="px-4 py-2.5 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[44px] cursor-pointer"
            >
              Disconnect
            </button>
          ) : (
            <button
              type="button"
              onClick={onConnect}
              className="px-5 py-2.5 rounded-lg text-sm font-medium bg-sky-600 hover:bg-sky-700 text-white transition-colors min-h-[44px] cursor-pointer"
            >
              Connect {HARDWARE_MODE_LABELS[settings.selectedMode]}
            </button>
          )}
        </div>
      </section>

      {/* Error banner */}
      {lastError && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-4 py-3.5 flex items-start justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-red-700 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-semibold text-red-950 dark:text-red-200">{lastError.message}</p>
              {lastError.details && (
                <p className="mt-1 font-mono text-xs text-red-800 dark:text-red-300 break-all">
                  {lastError.details}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClearError}
            className="text-sm font-medium text-red-800 dark:text-red-300 hover:underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* MODE A: ARDUINO UNO */}
      {settings.selectedMode === 'arduino' && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Mode A: Arduino Uno Configuration
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    arduino: { ...prev.arduino, transport: 'usb_serial' },
                  }))
                }
                className={`p-4 rounded-lg border text-left transition-colors min-h-[44px] cursor-pointer ${
                  settings.arduino.transport === 'usb_serial'
                    ? 'border-sky-600 dark:border-sky-500 bg-sky-50/60 dark:bg-sky-950/40'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-slate-100">
                  <Usb className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  USB Serial (Web Serial API)
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  {serialSupported
                    ? 'Supported in this browser.'
                    : 'Not supported in this browser/context (use Chrome or Edge on desktop).'}
                </p>
              </button>

              <button
                type="button"
                onClick={() =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    arduino: { ...prev.arduino, transport: 'hc05_bridge' },
                  }))
                }
                className={`p-4 rounded-lg border text-left transition-colors min-h-[44px] cursor-pointer ${
                  settings.arduino.transport === 'hc05_bridge'
                    ? 'border-sky-600 dark:border-sky-500 bg-sky-50/60 dark:bg-sky-950/40'
                    : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                }`}
              >
                <div className="flex items-center gap-2 font-semibold text-sm text-slate-900 dark:text-slate-100">
                  <Radio className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  HC-05 Bluetooth SPP Bridge
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  {nativeBtAvailable
                    ? 'Native Android bridge detected.'
                    : 'Requires Android native bridge or local WebSocket-to-SPP forwarder.'}
                </p>
              </button>
            </div>

            {settings.arduino.transport === 'usb_serial' ? (
              <div className="max-w-xs">
                <label
                  htmlFor="arduino-baud"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Serial baud rate
                </label>
                <select
                  id="arduino-baud"
                  value={settings.arduino.baudRate}
                  onChange={(e) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      arduino: { ...prev.arduino, baudRate: Number(e.target.value) },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm font-mono text-slate-900 dark:text-slate-100 min-h-[44px]"
                >
                  {[9600, 19200, 38400, 57600, 115200].map((baud) => (
                    <option key={baud} value={baud}>
                      {baud} baud
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 text-sm text-amber-950 dark:text-amber-200 flex items-start gap-3">
                  <Info className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">
                      Important: HC-05 Classic Bluetooth SPP Limitation
                    </p>
                    <p className="mt-1 text-amber-900/90 dark:text-amber-300/90">
                      Standard browser Web Bluetooth APIs only support Bluetooth Low Energy (BLE
                      GATT) and <strong>cannot</strong> pair directly with an HC-05 Classic SPP
                      module. To connect HC-05, either open SmartSight inside an Android WebView
                      exposing <code className="font-mono text-xs">window.SmartSightBridge</code>{' '}
                      or run a local serial-to-WebSocket bridge on your computer.
                    </p>
                  </div>
                </div>

                <div className="max-w-lg">
                  <label
                    htmlFor="hc05-ws-url"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Local SPP-to-WebSocket bridge URL
                  </label>
                  <input
                    id="hc05-ws-url"
                    type="text"
                    value={settings.arduino.bridgeWsUrl}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        arduino: { ...prev.arduino, bridgeWsUrl: e.target.value },
                      }))
                    }
                    placeholder="ws://127.0.0.1:8765"
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-slate-100 min-h-[44px]"
                  />
                </div>
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Arduino Connection & Output Format
              </h3>
              <button
                type="button"
                onClick={() => void copySnippet('arduino', ARDUINO_SKETCH)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
              >
                {copiedId === 'arduino' ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copy snippet
                  </>
                )}
              </button>
            </div>
            <ol className="list-decimal list-inside space-y-1 text-sm text-slate-600 dark:text-slate-400">
              <li>Send one newline-terminated JSON object or <code className="font-mono text-xs">L:80,R:35</code> line per reading.</li>
              <li>Use <code className="font-mono text-xs">null</code> (not <code className="font-mono text-xs">0</code>) when an ultrasonic sensor times out or is absent.</li>
              <li>For USB Serial, close the Arduino IDE Serial Monitor before clicking Connect.</li>
            </ol>
            <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 font-mono text-xs overflow-x-auto leading-relaxed">
              {ARDUINO_SKETCH}
            </pre>
          </section>
        </div>
      )}

      {/* MODE B: ESP32 */}
      {settings.selectedMode === 'esp32' && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Mode B: ESP32 Wi-Fi Configuration
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="sm:col-span-2">
                <label
                  htmlFor="esp32-host"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  ESP32 IP address or hostname
                </label>
                <input
                  id="esp32-host"
                  type="text"
                  value={settings.esp32.host}
                  onChange={(e) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      esp32: { ...prev.esp32, host: e.target.value },
                    }))
                  }
                  placeholder="192.168.4.1"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-slate-100 min-h-[44px]"
                />
              </div>

              <div>
                <label
                  htmlFor="esp32-port"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Port
                </label>
                <input
                  id="esp32-port"
                  type="number"
                  min={1}
                  max={65535}
                  value={settings.esp32.port}
                  onChange={(e) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      esp32: { ...prev.esp32, port: Number(e.target.value) },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 min-h-[44px]"
                />
              </div>

              <div>
                <label
                  htmlFor="esp32-protocol"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Protocol
                </label>
                <select
                  id="esp32-protocol"
                  value={settings.esp32.protocol}
                  onChange={(e) => {
                    const proto = e.target.value as 'websocket' | 'http';
                    onUpdateSettings((prev) => ({
                      ...prev,
                      esp32: {
                        ...prev.esp32,
                        protocol: proto,
                        port: proto === 'websocket' ? 81 : 80,
                        path: proto === 'websocket' ? '/' : '/data',
                      },
                    }));
                  }}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2.5 text-sm text-slate-900 dark:text-slate-100 min-h-[44px]"
                >
                  <option value="websocket">WebSocket</option>
                  <option value="http">HTTP Polling</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label
                  htmlFor="esp32-path"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Endpoint path
                </label>
                <input
                  id="esp32-path"
                  type="text"
                  value={settings.esp32.path}
                  onChange={(e) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      esp32: { ...prev.esp32, path: e.target.value },
                    }))
                  }
                  placeholder={settings.esp32.protocol === 'websocket' ? '/ws' : '/data'}
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-slate-100 min-h-[44px]"
                />
              </div>

              <div>
                <label
                  htmlFor="esp32-timeout"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Timeout (ms)
                </label>
                <input
                  id="esp32-timeout"
                  type="number"
                  min={1000}
                  max={15000}
                  step={500}
                  value={settings.esp32.timeoutMs}
                  onChange={(e) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      esp32: { ...prev.esp32, timeoutMs: Number(e.target.value) },
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 min-h-[44px]"
                />
              </div>

              {settings.esp32.protocol === 'http' && (
                <div>
                  <label
                    htmlFor="esp32-poll"
                    className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                  >
                    Poll interval (ms)
                  </label>
                  <input
                    id="esp32-poll"
                    type="number"
                    min={200}
                    max={10000}
                    step={100}
                    value={settings.esp32.pollIntervalMs}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        esp32: { ...prev.esp32, pollIntervalMs: Number(e.target.value) },
                      }))
                    }
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 min-h-[44px]"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-6 pt-1">
              <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer min-h-[40px]">
                <input
                  type="checkbox"
                  checked={settings.esp32.autoReconnect}
                  onChange={(e) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      esp32: { ...prev.esp32, autoReconnect: e.target.checked },
                    }))
                  }
                  className="w-4 h-4 accent-sky-600"
                />
                Auto-reconnect on drop
              </label>

              <label className="inline-flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 cursor-pointer min-h-[40px]">
                <input
                  type="checkbox"
                  checked={settings.esp32.useTls}
                  onChange={(e) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      esp32: { ...prev.esp32, useTls: e.target.checked },
                    }))
                  }
                  className="w-4 h-4 accent-sky-600"
                />
                Use TLS ({settings.esp32.protocol === 'websocket' ? 'wss://' : 'https://'})
              </label>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
              Target endpoint:{' '}
              <span className="font-mono text-slate-900 dark:text-slate-100">
                {esp32Endpoint}
              </span>
              {esp32ConfigError && (
                <p className="mt-1.5 text-red-700 dark:text-red-400 font-medium">
                  {esp32ConfigError}
                </p>
              )}
            </div>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                ESP32 Setup Instructions & JSON Format
              </h3>
              <button
                type="button"
                onClick={() => void copySnippet('esp32', ESP32_PAYLOAD)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
              >
                {copiedId === 'esp32' ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copy JSON
                  </>
                )}
              </button>
            </div>
            <ol className="list-decimal list-inside space-y-1 text-sm text-slate-600 dark:text-slate-400">
              <li>Connect your phone or computer to the same Wi-Fi network as the ESP32 (or the ESP32 Access Point at <code className="font-mono text-xs">192.168.4.1</code>).</li>
              <li>For HTTP mode, ensure the ESP32 responds with header <code className="font-mono text-xs">Access-Control-Allow-Origin: *</code>.</li>
              <li>Do not embed Wi-Fi passwords in SmartSight; configure them securely on the ESP32 firmware side.</li>
              <li>Note: If SmartSight is opened over HTTPS, modern browsers require TLS (<code className="font-mono text-xs">wss://</code>/<code className="font-mono text-xs">https://</code>) for non-localhost devices.</li>
            </ol>
            <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 font-mono text-xs overflow-x-auto leading-relaxed">
              {ESP32_PAYLOAD}
            </pre>
          </section>
        </div>
      )}

      {/* MODE C: VERILOG */}
      {settings.selectedMode === 'verilog' && (
        <div className="space-y-6">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Mode C: Verilog Simulation / FPGA Bridge
            </h2>

            <div className="rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 p-4 text-sm text-amber-950 dark:text-amber-200 flex items-start gap-3">
              <FlaskConical className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Clear Provenance Guarantee</p>
                <p className="mt-1 text-amber-900/90 dark:text-amber-300/90">
                  SmartSight never claims a Verilog testbench simulation is a live physical
                  sensor connection. Select whether your bridge carries simulated testbench
                  outputs or actual FPGA hardware measurements.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(
                [
                  {
                    id: 'simulation_ws',
                    title: 'Simulation Bridge (WS)',
                    desc: 'Labels incoming data as SIMULATED',
                  },
                  {
                    id: 'fpga_ws',
                    title: 'FPGA Hardware Bridge (WS)',
                    desc: 'Physical FPGA board over UART-to-WS',
                  },
                  {
                    id: 'manual_bridge',
                    title: 'Manual / PostMessage',
                    desc: 'Paste testbench output lines directly',
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      verilog: { ...prev.verilog, bridgeMode: opt.id },
                    }))
                  }
                  className={`p-3.5 rounded-lg border text-left transition-colors min-h-[44px] cursor-pointer ${
                    settings.verilog.bridgeMode === opt.id
                      ? 'border-sky-600 dark:border-sky-500 bg-sky-50/60 dark:bg-sky-950/40'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {opt.title}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">
                    {opt.desc}
                  </div>
                </button>
              ))}
            </div>

            {settings.verilog.bridgeMode !== 'manual_bridge' && (
              <div className="max-w-lg">
                <label
                  htmlFor="verilog-ws-url"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5"
                >
                  Software bridge WebSocket URL
                </label>
                <input
                  id="verilog-ws-url"
                  type="text"
                  value={settings.verilog.wsUrl}
                  onChange={(e) =>
                    onUpdateSettings((prev) => ({
                      ...prev,
                      verilog: { ...prev.verilog, wsUrl: e.target.value },
                    }))
                  }
                  placeholder="ws://127.0.0.1:8766"
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-slate-100 min-h-[44px]"
                />
              </div>
            )}

            {/* Direct Verilog output line parser */}
            <form
              onSubmit={handleVerilogSubmit}
              className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="verilog-line-input"
                  className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100"
                >
                  <Terminal className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                  Submit Verilog Output Line
                </label>
                <select
                  aria-label="Data provenance"
                  value={verilogInputSource}
                  onChange={(e) => setVerilogInputSource(e.target.value as DataSource)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-slate-200"
                >
                  <option value="simulation">Source: Testbench Simulation</option>
                  <option value="fpga_hardware">Source: Physical FPGA Hardware</option>
                </select>
              </div>
              <textarea
                id="verilog-line-input"
                rows={2}
                value={verilogInput}
                onChange={(e) => setVerilogInput(e.target.value)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm font-mono text-slate-900 dark:text-slate-100"
                placeholder='LEFT=80 RIGHT=35 FRONT=null DIR=RIGHT ALERT=HIGH  or  {"left_distance":80,"right_distance":35}'
              />
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-lg text-sm font-medium bg-sky-600 hover:bg-sky-700 text-white transition-colors min-h-[44px] cursor-pointer"
                >
                  Parse & Update Dashboard
                </button>
                {verilogFeedback && (
                  <span className="text-xs text-slate-600 dark:text-slate-400">
                    {verilogFeedback}
                  </span>
                )}
              </div>
            </form>
          </section>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Verilog Bridge Format Guide
              </h3>
              <button
                type="button"
                onClick={() => void copySnippet('verilog', VERILOG_BRIDGE_EXAMPLE)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 dark:text-sky-400 hover:underline cursor-pointer"
              >
                {copiedId === 'verilog' ? (
                  <>
                    <Check className="w-3.5 h-3.5" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" /> Copy format
                  </>
                )}
              </button>
            </div>
            <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 font-mono text-xs overflow-x-auto leading-relaxed">
              {VERILOG_BRIDGE_EXAMPLE}
            </pre>
          </section>
        </div>
      )}
    </div>
  );
}

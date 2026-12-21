import { parseRawInput } from '../core/dataProcessor';
import type {
  AlertThresholds,
  ArduinoSettings,
  ConnectionState,
} from '../types/smartsight';
import { createAdapterError, type AdapterCallbacks, type HardwareAdapter } from './types';

interface SerialPortLike {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
}

type NavigatorWithSerial = {
  serial?: {
    requestPort(): Promise<SerialPortLike>;
  };
};

interface AndroidBridgeWindow extends Window {
  SmartSightBridge?: {
    connectBluetooth?: () => boolean | Promise<boolean>;
    disconnectBluetooth?: () => void;
    isAvailable?: () => boolean;
  };
}

export function isWebSerialSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    typeof (navigator as unknown as NavigatorWithSerial).serial?.requestPort === 'function'
  );
}

export function isNativeBluetoothBridgeAvailable(): boolean {
  if (typeof window === 'undefined') return false;
  const bridge = (window as AndroidBridgeWindow).SmartSightBridge;
  return Boolean(bridge && typeof bridge.connectBluetooth === 'function');
}

export class ArduinoAdapter implements HardwareAdapter {
  public readonly mode = 'arduino' as const;
  private status: ConnectionState = 'disconnected';
  private port: SerialPortLike | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private ws: WebSocket | null = null;
  private keepReading = false;
  private lineBuffer = '';
  private messageListener: ((ev: MessageEvent) => void) | null = null;
  private connectTimer: number | null = null;

  constructor(
    private settings: ArduinoSettings,
    private thresholds: AlertThresholds,
    private callbacks: AdapterCallbacks
  ) {}

  public updateConfig(settings: ArduinoSettings, thresholds: AlertThresholds): void {
    this.settings = settings;
    this.thresholds = thresholds;
  }

  public getStatus(): ConnectionState {
    return this.status;
  }

  public getTransportLabel(): string {
    return this.settings.transport === 'usb_serial'
      ? `USB Serial (${this.settings.baudRate} baud)`
      : isNativeBluetoothBridgeAvailable()
        ? 'HC-05 Bluetooth SPP (Android Bridge)'
        : 'HC-05 Bluetooth SPP (Local Bridge)';
  }

  private setStatus(state: ConnectionState, message?: string): void {
    this.status = state;
    this.callbacks.onStatusChange(state, message);
  }

  private handleIncomingLine(rawLine: string): void {
    const trimmed = rawLine.trim();
    if (!trimmed) return;

    const result = parseRawInput(trimmed, this.thresholds);
    if (!result.ok) {
      this.callbacks.onError(
        createAdapterError('INVALID_DATA', result.error, trimmed.slice(0, 180))
      );
      return;
    }

    this.callbacks.onReading({
      packet: result.packet,
      hardwareMode: 'arduino',
      dataSource: 'hardware',
      transportLabel: this.getTransportLabel(),
      rawInput: trimmed,
    });
  }

  public async connect(): Promise<void> {
    if (this.status === 'connected' || this.status === 'connecting') return;

    if (this.settings.transport === 'usb_serial') {
      await this.connectUsbSerial();
    } else {
      await this.connectHc05Bridge();
    }
  }

  private async connectUsbSerial(): Promise<void> {
    if (!isWebSerialSupported()) {
      const msg =
        'USB Serial is not available in this browser or context. Use Chrome or Edge on desktop over HTTPS/localhost, or switch to the HC-05 Bridge mode.';
      this.setStatus('error', msg);
      this.callbacks.onError(createAdapterError('UNSUPPORTED_BROWSER', msg));
      return;
    }

    this.setStatus('connecting', 'Requesting USB serial port access…');
    try {
      const serial = (navigator as unknown as NavigatorWithSerial).serial!;
      const port = await serial.requestPort();
      await port.open({ baudRate: this.settings.baudRate });

      this.port = port;
      this.keepReading = true;
      this.lineBuffer = '';
      this.setStatus('connected', `Connected over USB Serial at ${this.settings.baudRate} baud.`);

      void this.readSerialLoop(port);
    } catch (err) {
      const e = err as { name?: string; message?: string };
      if (e?.name === 'NotFoundError' || e?.name === 'AbortError') {
        const msg = 'Port selection was cancelled. No Arduino Uno device was connected.';
        this.setStatus('disconnected', msg);
        this.callbacks.onError(createAdapterError('USER_CANCELLED', msg));
      } else {
        const msg = `Failed to open USB serial port: ${e?.message || 'Unknown error'}`;
        this.setStatus('error', msg);
        this.callbacks.onError(createAdapterError('CONNECTION_FAILED', msg));
      }
    }
  }

  private async readSerialLoop(port: SerialPortLike): Promise<void> {
    if (!port.readable) {
      this.callbacks.onError(
        createAdapterError('CONNECTION_FAILED', 'Selected serial port is not readable.')
      );
      await this.disconnect();
      return;
    }

    const decoder = new TextDecoder();
    const reader = port.readable.getReader();
    this.reader = reader;

    try {
      while (this.keepReading) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!value) continue;

        this.lineBuffer += decoder.decode(value, { stream: true });
        const lines = this.lineBuffer.split(/\r?\n/);
        this.lineBuffer = lines.pop() ?? '';

        for (const line of lines) {
          this.handleIncomingLine(line);
        }
      }
    } catch (err) {
      if (this.keepReading) {
        const msg = `USB serial read error: ${err instanceof Error ? err.message : 'Device disconnected'}`;
        this.setStatus('error', msg);
        this.callbacks.onError(createAdapterError('DISCONNECTED', msg));
      }
    } finally {
      try {
        reader.releaseLock();
      } catch {
        // Already released
      }
      this.reader = null;
      if (this.keepReading) {
        this.keepReading = false;
        this.setStatus('disconnected', 'Arduino Uno USB serial disconnected.');
      }
    }
  }

  private async connectHc05Bridge(): Promise<void> {
    // 1. Check native Android WebView / wrapper bridge first
    const win = window as AndroidBridgeWindow;
    if (win.SmartSightBridge?.connectBluetooth) {
      this.setStatus('connecting', 'Connecting to HC-05 via Android native bridge…');
      try {
        const ok = await win.SmartSightBridge.connectBluetooth();
        if (!ok) {
          const msg = 'Android bridge declined or could not pair with HC-05 module.';
          this.setStatus('error', msg);
          this.callbacks.onError(createAdapterError('CONNECTION_FAILED', msg));
          return;
        }
        this.messageListener = (ev: MessageEvent) => {
          if (typeof ev.data === 'string') {
            this.handleIncomingLine(ev.data);
          } else if (ev.data && typeof ev.data === 'object' && ev.data.type === 'SMARTSIGHT_HC05') {
            this.handleIncomingLine(
              typeof ev.data.payload === 'string'
                ? ev.data.payload
                : JSON.stringify(ev.data.payload)
            );
          }
        };
        window.addEventListener('message', this.messageListener);
        this.setStatus('connected', 'Connected to HC-05 via Android native bridge.');
        return;
      } catch (err) {
        const msg = `Native Bluetooth bridge error: ${err instanceof Error ? err.message : 'Unknown error'}`;
        this.setStatus('error', msg);
        this.callbacks.onError(createAdapterError('BRIDGE_UNAVAILABLE', msg));
        return;
      }
    }

    // 2. Otherwise attempt configured local WebSocket-to-SPP bridge (if provided)
    const wsUrl = this.settings.bridgeWsUrl.trim();
    if (!wsUrl || (!wsUrl.startsWith('ws://') && !wsUrl.startsWith('wss://'))) {
      const msg =
        'Standard browser Web Bluetooth only supports BLE (GATT) and cannot connect directly to HC-05 Classic Bluetooth SPP. Use the Android native bridge or enter a valid local WebSocket-to-SPP bridge URL (ws://...).';
      this.setStatus('error', msg);
      this.callbacks.onError(createAdapterError('BRIDGE_UNAVAILABLE', msg));
      return;
    }

    if (
      window.location.protocol === 'https:' &&
      wsUrl.startsWith('ws://') &&
      !wsUrl.includes('127.0.0.1') &&
      !wsUrl.includes('localhost')
    ) {
      const msg =
        'Blocked by browser mixed-content security: an HTTPS page cannot connect to an insecure ws:// address on a remote host.';
      this.setStatus('error', msg);
      this.callbacks.onError(createAdapterError('MIXED_CONTENT', msg));
      return;
    }

    this.setStatus('connecting', `Connecting to HC-05 bridge at ${wsUrl}…`);
    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      this.connectTimer = window.setTimeout(() => {
        if (this.status === 'connecting') {
          ws.close();
          const msg = `Timed out connecting to HC-05 Bluetooth bridge at ${wsUrl}. Confirm your Android bridge or local SPP forwarder is running.`;
          this.setStatus('error', msg);
          this.callbacks.onError(createAdapterError('TIMEOUT', msg));
        }
      }, 4500);

      ws.onopen = () => {
        this.clearTimer();
        this.setStatus('connected', `Connected to HC-05 bridge (${wsUrl}).`);
      };

      ws.onmessage = (event) => {
        if (typeof event.data === 'string') {
          this.handleIncomingLine(event.data);
        }
      };

      ws.onerror = () => {
        this.clearTimer();
        const msg = `Could not reach HC-05 Bluetooth bridge at ${wsUrl}. Direct Classic Bluetooth SPP is unsupported by browsers without a bridge.`;
        this.setStatus('error', msg);
        this.callbacks.onError(createAdapterError('BRIDGE_UNAVAILABLE', msg));
      };

      ws.onclose = () => {
        this.clearTimer();
        if (this.status === 'connected') {
          this.setStatus('disconnected', 'HC-05 bridge connection closed.');
        }
        this.ws = null;
      };
    } catch (err) {
      this.clearTimer();
      const msg = `Failed to initialize HC-05 bridge socket: ${err instanceof Error ? err.message : 'Unknown error'}`;
      this.setStatus('error', msg);
      this.callbacks.onError(createAdapterError('BRIDGE_UNAVAILABLE', msg));
    }
  }

  private clearTimer(): void {
    if (this.connectTimer !== null) {
      window.clearTimeout(this.connectTimer);
      this.connectTimer = null;
    }
  }

  public async disconnect(): Promise<void> {
    this.keepReading = false;
    this.clearTimer();

    if (this.messageListener) {
      window.removeEventListener('message', this.messageListener);
      this.messageListener = null;
    }

    const win = window as AndroidBridgeWindow;
    if (win.SmartSightBridge?.disconnectBluetooth && this.settings.transport === 'hc05_bridge') {
      try {
        win.SmartSightBridge.disconnectBluetooth();
      } catch {
        // Safe cleanup
      }
    }

    if (this.reader) {
      try {
        await this.reader.cancel();
      } catch {
        // Ignore cancel failure
      }
      this.reader = null;
    }

    if (this.port) {
      try {
        await this.port.close();
      } catch {
        // Ignore close failure
      }
      this.port = null;
    }

    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore close failure
      }
      this.ws = null;
    }

    this.lineBuffer = '';
    this.setStatus('disconnected', 'Arduino Uno disconnected.');
  }
}

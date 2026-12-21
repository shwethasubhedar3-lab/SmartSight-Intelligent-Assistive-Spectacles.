import { parseRawInput } from '../core/dataProcessor';
import type {
  AlertThresholds,
  ConnectionState,
  Esp32Settings,
} from '../types/smartsight';
import { createAdapterError, type AdapterCallbacks, type HardwareAdapter } from './types';

const MAX_RECONNECT_ATTEMPTS = 4;

export function buildEsp32Endpoint(settings: Esp32Settings): string {
  const host = settings.host.trim();
  const normalizedPath = settings.path.trim()
    ? settings.path.trim().startsWith('/')
      ? settings.path.trim()
      : `/${settings.path.trim()}`
    : '/';

  const portPart = settings.port ? `:${settings.port}` : '';

  if (settings.protocol === 'websocket') {
    const scheme = settings.useTls ? 'wss' : 'ws';
    return `${scheme}://${host}${portPart}${normalizedPath}`;
  }
  const scheme = settings.useTls ? 'https' : 'http';
  return `${scheme}://${host}${portPart}${normalizedPath}`;
}

export function validateEsp32Settings(settings: Esp32Settings): string | null {
  const host = settings.host.trim();
  if (!host) return 'Enter an ESP32 IP address or local hostname (for example 192.168.4.1).';
  if (/\s/.test(host)) return 'ESP32 IP address or hostname cannot contain spaces.';
  if (!Number.isInteger(settings.port) || settings.port < 1 || settings.port > 65535) {
    return 'Port must be a whole number between 1 and 65535.';
  }
  return null;
}

export class Esp32Adapter implements HardwareAdapter {
  public readonly mode = 'esp32' as const;
  private status: ConnectionState = 'disconnected';
  private ws: WebSocket | null = null;
  private pollTimer: number | null = null;
  private timeoutTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private abortController: AbortController | null = null;
  private manualDisconnect = false;
  private reconnectAttempts = 0;

  constructor(
    private settings: Esp32Settings,
    private thresholds: AlertThresholds,
    private callbacks: AdapterCallbacks
  ) {}

  public updateConfig(settings: Esp32Settings, thresholds: AlertThresholds): void {
    this.settings = settings;
    this.thresholds = thresholds;
  }

  public getStatus(): ConnectionState {
    return this.status;
  }

  public getTransportLabel(): string {
    const proto = this.settings.protocol === 'websocket' ? 'Wi-Fi WebSocket' : 'Wi-Fi HTTP';
    return `${proto} (${this.settings.host}:${this.settings.port})`;
  }

  private setStatus(state: ConnectionState, message?: string): void {
    this.status = state;
    this.callbacks.onStatusChange(state, message);
  }

  private handleIncomingPayload(raw: string): void {
    const result = parseRawInput(raw, this.thresholds);
    if (!result.ok) {
      this.callbacks.onError(
        createAdapterError('INVALID_DATA', result.error, raw.slice(0, 180))
      );
      return;
    }

    this.callbacks.onReading({
      packet: result.packet,
      hardwareMode: 'esp32',
      dataSource: 'hardware',
      transportLabel: this.getTransportLabel(),
      rawInput: raw,
    });
  }

  private isMixedContentBlocked(url: string): boolean {
    if (typeof window === 'undefined') return false;
    if (window.location.protocol !== 'https:') return false;
    const isInsecure = url.startsWith('ws://') || url.startsWith('http://');
    if (!isInsecure) return false;
    const host = this.settings.host.trim().toLowerCase();
    return host !== 'localhost' && host !== '127.0.0.1';
  }

  public async connect(): Promise<void> {
    if (this.status === 'connected' || this.status === 'connecting') return;

    const validationError = validateEsp32Settings(this.settings);
    if (validationError) {
      this.setStatus('error', validationError);
      this.callbacks.onError(createAdapterError('INVALID_CONFIG', validationError));
      return;
    }

    const endpoint = buildEsp32Endpoint(this.settings);
    if (this.isMixedContentBlocked(endpoint)) {
      const msg =
        `Browser mixed-content policy blocks connecting from HTTPS to insecure ${endpoint}. Enable TLS (wss/https) on the ESP32 or serve SmartSight over HTTP on your local network.`;
      this.setStatus('error', msg);
      this.callbacks.onError(createAdapterError('MIXED_CONTENT', msg));
      return;
    }

    this.manualDisconnect = false;
    this.reconnectAttempts = 0;

    if (this.settings.protocol === 'websocket') {
      this.openWebSocket(endpoint);
    } else {
      await this.startHttpPolling(endpoint);
    }
  }

  private openWebSocket(endpoint: string): void {
    this.clearTimers();
    this.setStatus(
      this.reconnectAttempts > 0 ? 'reconnecting' : 'connecting',
      this.reconnectAttempts > 0
        ? `Reconnecting to ESP32 (${this.reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS})…`
        : `Connecting to ESP32 at ${endpoint}…`
    );

    try {
      const ws = new WebSocket(endpoint);
      this.ws = ws;

      this.timeoutTimer = window.setTimeout(() => {
        if (this.status === 'connecting' || this.status === 'reconnecting') {
          ws.close();
          const msg = `Connection timed out after ${this.settings.timeoutMs} ms while reaching ${endpoint}. Verify the ESP32 is powered on and on the same Wi-Fi network.`;
          this.handleFailure(msg, 'TIMEOUT', endpoint);
        }
      }, this.settings.timeoutMs);

      ws.onopen = () => {
        this.clearTimeoutTimer();
        this.reconnectAttempts = 0;
        this.setStatus('connected', `Connected to ESP32 WebSocket at ${endpoint}.`);
      };

      ws.onmessage = (event) => {
        if (typeof event.data === 'string') {
          this.handleIncomingPayload(event.data);
        } else {
          this.callbacks.onError(
            createAdapterError('INVALID_DATA', 'ESP32 sent a non-text WebSocket frame.')
          );
        }
      };

      ws.onerror = () => {
        this.clearTimeoutTimer();
        if (!this.manualDisconnect) {
          this.handleFailure(
            `Unable to connect to ESP32 WebSocket at ${endpoint}. Check IP address, port, and firewall.`,
            'CONNECTION_FAILED',
            endpoint
          );
        }
      };

      ws.onclose = () => {
        this.clearTimeoutTimer();
        this.ws = null;
        if (this.manualDisconnect) {
          this.setStatus('disconnected', 'ESP32 disconnected.');
          return;
        }
        if (this.status === 'connected') {
          this.handleFailure(
            `ESP32 WebSocket connection to ${endpoint} was closed unexpectedly.`,
            'DISCONNECTED',
            endpoint
          );
        }
      };
    } catch (err) {
      const msg = `Failed to open WebSocket: ${err instanceof Error ? err.message : 'Unknown error'}`;
      this.setStatus('error', msg);
      this.callbacks.onError(createAdapterError('CONNECTION_FAILED', msg));
    }
  }

  private async startHttpPolling(endpoint: string): Promise<void> {
    this.clearTimers();
    this.setStatus('connecting', `Requesting sensor data from ${endpoint}…`);

    const ok = await this.fetchHttpOnce(endpoint);
    if (!ok || this.manualDisconnect) return;

    this.setStatus('connected', `Polling ESP32 HTTP endpoint at ${endpoint}.`);
    const interval = Math.max(200, this.settings.pollIntervalMs);
    this.pollTimer = window.setInterval(() => {
      if (this.manualDisconnect) return;
      void this.fetchHttpOnce(endpoint);
    }, interval);
  }

  private async fetchHttpOnce(endpoint: string): Promise<boolean> {
    if (this.abortController) {
      this.abortController.abort();
    }
    const controller = new AbortController();
    this.abortController = controller;

    const timer = window.setTimeout(() => {
      controller.abort();
    }, this.settings.timeoutMs);

    try {
      const response = await fetch(endpoint, {
        method: 'GET',
        signal: controller.signal,
        cache: 'no-store',
        headers: { Accept: 'application/json, text/plain' },
      });

      window.clearTimeout(timer);

      if (!response.ok) {
        const msg = `ESP32 returned HTTP ${response.status} (${response.statusText || 'Request failed'}).`;
        this.handleFailure(msg, 'CONNECTION_FAILED', endpoint);
        return false;
      }

      const text = await response.text();
      this.reconnectAttempts = 0;
      if (this.status !== 'connected') {
        this.setStatus('connected', `Connected to ESP32 HTTP endpoint at ${endpoint}.`);
      }
      this.handleIncomingPayload(text);
      return true;
    } catch (err) {
      window.clearTimeout(timer);
      if (this.manualDisconnect) return false;
      const e = err as { name?: string; message?: string };
      if (e?.name === 'AbortError') {
        this.handleFailure(
          `HTTP request to ${endpoint} timed out after ${this.settings.timeoutMs} ms.`,
          'TIMEOUT',
          endpoint
        );
      } else {
        this.handleFailure(
          `Could not reach ESP32 at ${endpoint}. Ensure the device allows CORS and is reachable on your network.`,
          'CONNECTION_FAILED',
          endpoint
        );
      }
      return false;
    }
  }

  private handleFailure(
    message: string,
    code: 'TIMEOUT' | 'CONNECTION_FAILED' | 'DISCONNECTED',
    endpoint: string
  ): void {
    this.callbacks.onError(createAdapterError(code, message));

    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }

    if (
      this.settings.autoReconnect &&
      !this.manualDisconnect &&
      this.reconnectAttempts < MAX_RECONNECT_ATTEMPTS
    ) {
      this.reconnectAttempts += 1;
      const delayMs = Math.min(8000, 1200 * this.reconnectAttempts);
      this.setStatus(
        'reconnecting',
        `Connection lost. Retrying in ${(delayMs / 1000).toFixed(1)}s (${this.reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS})…`
      );
      this.reconnectTimer = window.setTimeout(() => {
        if (this.manualDisconnect) return;
        if (this.settings.protocol === 'websocket') {
          this.openWebSocket(endpoint);
        } else {
          void this.startHttpPolling(endpoint);
        }
      }, delayMs);
    } else {
      this.setStatus('error', message);
    }
  }

  private clearTimeoutTimer(): void {
    if (this.timeoutTimer !== null) {
      window.clearTimeout(this.timeoutTimer);
      this.timeoutTimer = null;
    }
  }

  private clearTimers(): void {
    this.clearTimeoutTimer();
    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  public async disconnect(): Promise<void> {
    this.manualDisconnect = true;
    this.clearTimers();

    if (this.abortController) {
      this.abortController.abort();
      this.abortController = null;
    }

    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Ignore close errors
      }
      this.ws = null;
    }

    this.reconnectAttempts = 0;
    this.setStatus('disconnected', 'ESP32 disconnected.');
  }
}

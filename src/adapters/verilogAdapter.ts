import { parseRawInput } from '../core/dataProcessor';
import type {
  AlertThresholds,
  ConnectionState,
  DataSource,
  VerilogSettings,
} from '../types/smartsight';
import { createAdapterError, type AdapterCallbacks, type HardwareAdapter } from './types';

export class VerilogAdapter implements HardwareAdapter {
  public readonly mode = 'verilog' as const;
  private status: ConnectionState = 'disconnected';
  private ws: WebSocket | null = null;
  private timeoutTimer: number | null = null;
  private messageListener: ((ev: MessageEvent) => void) | null = null;

  constructor(
    private settings: VerilogSettings,
    private thresholds: AlertThresholds,
    private callbacks: AdapterCallbacks
  ) {}

  public updateConfig(settings: VerilogSettings, thresholds: AlertThresholds): void {
    this.settings = settings;
    this.thresholds = thresholds;
  }

  public getStatus(): ConnectionState {
    return this.status;
  }

  public getDataSource(): DataSource {
    return this.settings.bridgeMode === 'fpga_ws' ? 'fpga_hardware' : 'simulation';
  }

  public getTransportLabel(): string {
    if (this.settings.bridgeMode === 'fpga_ws') {
      return 'FPGA Bridge (WebSocket)';
    }
    if (this.settings.bridgeMode === 'manual_bridge') {
      return 'Verilog Testbench (Manual Input)';
    }
    return 'Verilog Simulation Bridge (WebSocket)';
  }

  private setStatus(state: ConnectionState, message?: string): void {
    this.status = state;
    this.callbacks.onStatusChange(state, message);
  }

  /**
   * Parses and injects a Verilog simulation line or FPGA output frame
   * through the shared SmartSight data processor. Explicitly flags whether
   * the data is simulated or from a physical FPGA hardware bridge.
   */
  public submitBridgeOutput(raw: string, explicitSource?: DataSource): boolean {
    const result = parseRawInput(raw, this.thresholds);
    if (!result.ok) {
      this.callbacks.onError(
        createAdapterError('INVALID_DATA', result.error, raw.slice(0, 180))
      );
      return false;
    }

    const source = explicitSource ?? this.getDataSource();
    this.callbacks.onReading({
      packet: result.packet,
      hardwareMode: 'verilog',
      dataSource: source,
      transportLabel:
        source === 'fpga_hardware'
          ? 'Verilog FPGA Hardware Bridge'
          : 'Verilog Testbench Simulation',
      rawInput: raw,
    });
    return true;
  }

  public async connect(): Promise<void> {
    if (this.status === 'connected' || this.status === 'connecting') return;

    if (this.settings.bridgeMode === 'manual_bridge') {
      this.attachPostMessageListener();
      this.setStatus(
        'connected',
        'Listening for manual testbench output or postMessage bridge frames (SIMULATION).'
      );
      return;
    }

    const wsUrl = this.settings.wsUrl.trim();
    if (!wsUrl || (!wsUrl.startsWith('ws://') && !wsUrl.startsWith('wss://'))) {
      const msg = 'Enter a valid WebSocket bridge URL starting with ws:// or wss://.';
      this.setStatus('error', msg);
      this.callbacks.onError(createAdapterError('INVALID_CONFIG', msg));
      return;
    }

    if (
      window.location.protocol === 'https:' &&
      wsUrl.startsWith('ws://') &&
      !wsUrl.includes('127.0.0.1') &&
      !wsUrl.includes('localhost')
    ) {
      const msg =
        'Mixed-content restriction: an HTTPS page cannot open an insecure ws:// connection to a non-local host.';
      this.setStatus('error', msg);
      this.callbacks.onError(createAdapterError('MIXED_CONTENT', msg));
      return;
    }

    this.attachPostMessageListener();
    this.setStatus('connecting', `Connecting to Verilog software bridge at ${wsUrl}…`);

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      this.timeoutTimer = window.setTimeout(() => {
        if (this.status === 'connecting') {
          ws.close();
          const msg = `Timed out waiting for Verilog bridge at ${wsUrl}. Confirm your local simulation or FPGA bridge script is running.`;
          this.setStatus('error', msg);
          this.callbacks.onError(createAdapterError('TIMEOUT', msg));
        }
      }, this.settings.timeoutMs);

      ws.onopen = () => {
        this.clearTimer();
        const label =
          this.settings.bridgeMode === 'fpga_ws'
            ? `Connected to FPGA hardware bridge (${wsUrl}).`
            : `Connected to Verilog simulation bridge (${wsUrl}). Data is SIMULATED.`;
        this.setStatus('connected', label);
      };

      ws.onmessage = (event) => {
        if (typeof event.data === 'string') {
          this.submitBridgeOutput(event.data);
        } else {
          this.callbacks.onError(
            createAdapterError('INVALID_DATA', 'Verilog bridge sent a non-text frame.')
          );
        }
      };

      ws.onerror = () => {
        this.clearTimer();
        const msg = `Could not reach Verilog bridge at ${wsUrl}. No testbench or FPGA stream was connected.`;
        this.setStatus('error', msg);
        this.callbacks.onError(createAdapterError('BRIDGE_UNAVAILABLE', msg));
      };

      ws.onclose = () => {
        this.clearTimer();
        this.ws = null;
        if (this.status === 'connected') {
          this.setStatus('disconnected', 'Verilog bridge disconnected.');
        }
      };
    } catch (err) {
      this.clearTimer();
      const msg = `Failed to connect to Verilog bridge: ${err instanceof Error ? err.message : 'Unknown error'}`;
      this.setStatus('error', msg);
      this.callbacks.onError(createAdapterError('CONNECTION_FAILED', msg));
    }
  }

  private attachPostMessageListener(): void {
    if (this.messageListener) return;
    this.messageListener = (ev: MessageEvent) => {
      if (!ev.data || typeof ev.data !== 'object') return;
      const msg = ev.data as {
        type?: string;
        payload?: string | Record<string, unknown>;
        source?: string;
      };
      if (msg.type !== 'SMARTSIGHT_VERILOG') return;
      const payloadStr =
        typeof msg.payload === 'string' ? msg.payload : JSON.stringify(msg.payload ?? {});
      const source: DataSource =
        msg.source === 'fpga_hardware' ? 'fpga_hardware' : 'simulation';
      this.submitBridgeOutput(payloadStr, source);
    };
    window.addEventListener('message', this.messageListener);
  }

  private clearTimer(): void {
    if (this.timeoutTimer !== null) {
      window.clearTimeout(this.timeoutTimer);
      this.timeoutTimer = null;
    }
  }

  public async disconnect(): Promise<void> {
    this.clearTimer();
    if (this.messageListener) {
      window.removeEventListener('message', this.messageListener);
      this.messageListener = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Safe close
      }
      this.ws = null;
    }
    this.setStatus('disconnected', 'Verilog bridge disconnected.');
  }
}

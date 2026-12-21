import type {
  AdapterError,
  ConnectionState,
  HardwareMode,
  ProcessedReading,
} from '../types/smartsight';

export interface AdapterCallbacks {
  onReading: (reading: ProcessedReading) => void;
  onStatusChange: (state: ConnectionState, message?: string) => void;
  onError: (error: AdapterError) => void;
}

export interface HardwareAdapter {
  readonly mode: HardwareMode;
  getStatus(): ConnectionState;
  getTransportLabel(): string;
  connect(): Promise<void>;
  disconnect(): Promise<void>;
}

export function createAdapterError(
  code: AdapterError['code'],
  message: string,
  details?: string
): AdapterError {
  return {
    code,
    message,
    details,
    timestamp: new Date().toISOString(),
  };
}

import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  MoveHorizontal,
  Pause,
  Play,
  Plug,
  PlugZap,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Volume2,
  VolumeX,
  WifiOff,
} from 'lucide-react';
import { formatDistance, formatTimestamp } from '../core/dataProcessor';
import type {
  AdapterError,
  AlertThresholds,
  AppView,
  ConnectionState,
  Direction,
  HardwareMode,
  ProcessedReading,
} from '../types/smartsight';
import {
  ALERT_LEVEL_LABELS,
  DIRECTION_LABELS,
  HARDWARE_MODE_LABELS,
} from '../types/smartsight';
import { SpatialRadar } from './SpatialRadar';

interface DashboardViewProps {
  selectedMode: HardwareMode;
  connectionState: ConnectionState;
  statusMessage: string;
  activeTransportLabel: string;
  demoActive: boolean;
  isMonitoring: boolean;
  onToggleMonitoring: () => void;
  latestReading: ProcessedReading | null;
  lastError: AdapterError | null;
  onClearError: () => void;
  voiceEnabled: boolean;
  onToggleVoice: () => void;
  lastAnnouncement: string | null;
  onRepeatAlert: () => void;
  thresholds: AlertThresholds;
  onConnect: () => void;
  onDisconnect: () => void;
  onStopDemo: () => void;
  onNavigate: (view: AppView) => void;
}

function DirectionIcon({ direction }: { direction: Direction }) {
  switch (direction) {
    case 'LEFT':
      return <ArrowLeft className="w-6 h-6" />;
    case 'RIGHT':
      return <ArrowRight className="w-6 h-6" />;
    case 'FRONT':
      return <ArrowUp className="w-6 h-6" />;
    case 'BOTH':
      return <MoveHorizontal className="w-6 h-6" />;
    default:
      return <CheckCircle2 className="w-6 h-6" />;
  }
}

export function DashboardView({
  selectedMode,
  connectionState,
  statusMessage,
  activeTransportLabel,
  demoActive,
  isMonitoring,
  onToggleMonitoring,
  latestReading,
  lastError,
  onClearError,
  voiceEnabled,
  onToggleVoice,
  lastAnnouncement,
  onRepeatAlert,
  thresholds,
  onConnect,
  onDisconnect,
  onStopDemo,
  onNavigate,
}: DashboardViewProps) {
  const [showJson, setShowJson] = useState(false);

  const packet = latestReading?.packet ?? null;
  const isSimulated = latestReading?.dataSource === 'simulation' || demoActive;
  const isConnected = connectionState === 'connected';
  const isBusy = connectionState === 'connecting' || connectionState === 'reconnecting';

  const statusMeta = (() => {
    if (demoActive) {
      return {
        label: 'Demonstration Mode (Simulated)',
        tone: 'text-amber-700 dark:text-amber-400',
        icon: FlaskConical,
      };
    }
    if (connectionState === 'connected') {
      return {
        label:
          latestReading?.dataSource === 'simulation'
            ? 'Connected (Simulation Bridge)'
            : 'Connected',
        tone:
          latestReading?.dataSource === 'simulation'
            ? 'text-amber-700 dark:text-amber-400'
            : 'text-emerald-700 dark:text-emerald-400',
        icon: PlugZap,
      };
    }
    if (connectionState === 'connecting') {
      return {
        label: 'Connecting…',
        tone: 'text-sky-700 dark:text-sky-400',
        icon: Plug,
      };
    }
    if (connectionState === 'reconnecting') {
      return {
        label: 'Reconnecting…',
        tone: 'text-amber-700 dark:text-amber-400',
        icon: RotateCcw,
      };
    }
    if (connectionState === 'error') {
      return {
        label: 'Connection Error',
        tone: 'text-red-700 dark:text-red-400',
        icon: AlertTriangle,
      };
    }
    return {
      label: 'Disconnected',
      tone: 'text-slate-600 dark:text-slate-400',
      icon: WifiOff,
    };
  })();

  const StatusIcon = statusMeta.icon;

  const alertTone = (() => {
    if (!packet) return 'text-slate-500 dark:text-slate-400';
    if (packet.alert_level === 'HIGH') return 'text-red-700 dark:text-red-400';
    if (packet.alert_level === 'MEDIUM') return 'text-amber-700 dark:text-amber-400';
    return 'text-emerald-700 dark:text-emerald-400';
  })();

  const AlertIcon = (() => {
    if (!packet) return ShieldCheck;
    if (packet.alert_level === 'HIGH') return ShieldAlert;
    if (packet.alert_level === 'MEDIUM') return AlertTriangle;
    return ShieldCheck;
  })();

  const distanceValueClass = (val: number | null | undefined) => {
    if (val === null || val === undefined) return 'text-slate-400 dark:text-slate-500';
    if (val <= thresholds.highCm) return 'text-red-700 dark:text-red-400';
    if (val <= thresholds.mediumCm) return 'text-amber-700 dark:text-amber-400';
    return 'text-slate-900 dark:text-slate-100';
  };

  return (
    <div className="space-y-6">
      {/* Page header & primary connection action */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Dashboard
          </h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-slate-600 dark:text-slate-400">
            <span className={`inline-flex items-center gap-1.5 font-semibold ${statusMeta.tone}`}>
              <StatusIcon className="w-4 h-4" aria-hidden="true" />
              {statusMeta.label}
            </span>
            <span aria-hidden="true">·</span>
            <span>{HARDWARE_MODE_LABELS[selectedMode]}</span>
            <span aria-hidden="true">·</span>
            <span>{isMonitoring ? 'Monitoring active' : 'Monitoring paused'}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-xs">
              Last data: {formatTimestamp(packet?.timestamp ?? null)}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {demoActive ? (
            <button
              type="button"
              onClick={onStopDemo}
              className="px-4 py-2.5 rounded-lg text-sm font-medium bg-amber-600 hover:bg-amber-700 text-white transition-colors min-h-[44px] whitespace-nowrap cursor-pointer"
            >
              Exit Demo Mode
            </button>
          ) : isConnected || isBusy ? (
            <button
              type="button"
              onClick={onDisconnect}
              className="px-4 py-2.5 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[44px] whitespace-nowrap cursor-pointer"
            >
              Disconnect
            </button>
          ) : (
            <button
              type="button"
              onClick={onConnect}
              className="px-4 py-2.5 rounded-lg text-sm font-medium bg-sky-600 hover:bg-sky-700 text-white transition-colors min-h-[44px] whitespace-nowrap cursor-pointer"
            >
              Connect {HARDWARE_MODE_LABELS[selectedMode]}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('connections')}
            className="px-4 py-2.5 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[44px] whitespace-nowrap cursor-pointer"
          >
            Configure
          </button>
        </div>
      </div>

      {/* Explicit simulation warning banner — never confuse simulated readings with live hardware */}
      {isSimulated && (
        <div
          role="status"
          className="rounded-xl border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/40 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        >
          <div className="flex items-start gap-3">
            <FlaskConical
              className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="text-sm">
              <p className="font-semibold text-amber-950 dark:text-amber-200">
                Simulated Data Active — Not Live Hardware
              </p>
              <p className="text-amber-900/90 dark:text-amber-300/90 mt-0.5">
                {demoActive
                  ? 'Displayed obstacle readings are generated by Demonstration Mode for testing.'
                  : 'Displayed values originate from a Verilog testbench simulation bridge, not physical sensors.'}
              </p>
            </div>
          </div>
          {demoActive && (
            <button
              type="button"
              onClick={() => onNavigate('demo')}
              className="text-sm font-semibold text-amber-900 dark:text-amber-200 underline underline-offset-4 hover:no-underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open Controls
            </button>
          )}
        </div>
      )}

      {/* Real error display */}
      {lastError && (
        <div
          role="alert"
          className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 px-4 py-3.5 flex items-start justify-between gap-4"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="w-5 h-5 text-red-700 dark:text-red-400 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="text-sm">
              <p className="font-semibold text-red-950 dark:text-red-200">{lastError.message}</p>
              {lastError.details && (
                <p className="mt-1 font-mono text-xs text-red-800 dark:text-red-300 break-all">
                  Payload: {lastError.details}
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClearError}
            className="text-sm font-medium text-red-800 dark:text-red-300 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Primary KPI Strip: Left, Front, Right distances */}
      <section aria-label="Sensor distances" className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-sm font-medium text-slate-600 dark:text-slate-400">
            Left obstacle distance
          </div>
          <div
            className={`mt-2 font-mono text-4xl font-semibold tabular-nums tracking-tight ${distanceValueClass(
              packet?.left_distance
            )}`}
          >
            {packet ? formatDistance(packet.left_distance) : '—'}
          </div>
          <div className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {packet
              ? packet.left_distance === null
                ? 'Sensor reading unavailable'
                : packet.left_distance <= thresholds.highCm
                  ? `Close (≤ ${thresholds.highCm} cm)`
                  : packet.left_distance <= thresholds.mediumCm
                    ? `Nearby (≤ ${thresholds.mediumCm} cm)`
                    : 'Clear range'
              : 'No data received'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-sm font-medium text-slate-600 dark:text-slate-400">
            Front obstacle distance
          </div>
          <div
            className={`mt-2 font-mono text-4xl font-semibold tabular-nums tracking-tight ${distanceValueClass(
              packet?.front_distance
            )}`}
          >
            {packet ? formatDistance(packet.front_distance) : '—'}
          </div>
          <div className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {packet
              ? packet.front_distance === null
                ? 'Not reported by sensor'
                : packet.front_distance <= thresholds.highCm
                  ? `Close (≤ ${thresholds.highCm} cm)`
                  : packet.front_distance <= thresholds.mediumCm
                    ? `Nearby (≤ ${thresholds.mediumCm} cm)`
                    : 'Clear range'
              : 'Optional center sensor'}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <div className="text-sm font-medium text-slate-600 dark:text-slate-400">
            Right obstacle distance
          </div>
          <div
            className={`mt-2 font-mono text-4xl font-semibold tabular-nums tracking-tight ${distanceValueClass(
              packet?.right_distance
            )}`}
          >
            {packet ? formatDistance(packet.right_distance) : '—'}
          </div>
          <div className="mt-2 text-xs text-slate-500 dark:text-slate-400">
            {packet
              ? packet.right_distance === null
                ? 'Sensor reading unavailable'
                : packet.right_distance <= thresholds.highCm
                  ? `Close (≤ ${thresholds.highCm} cm)`
                  : packet.right_distance <= thresholds.mediumCm
                    ? `Nearby (≤ ${thresholds.mediumCm} cm)`
                    : 'Clear range'
              : 'No data received'}
          </div>
        </div>
      </section>

      {/* Main split: Spatial diagram + Direction / Alert & Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
        <section className="xl:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                Spatial View
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {activeTransportLabel}
                {isSimulated ? ' · Simulated' : ''}
              </p>
            </div>
            {!packet && !demoActive && (
              <button
                type="button"
                onClick={() => onNavigate('demo')}
                className="text-sm font-medium text-sky-700 dark:text-sky-400 hover:underline whitespace-nowrap cursor-pointer"
              >
                Try Demo Mode
              </button>
            )}
          </div>

          <SpatialRadar reading={latestReading} thresholds={thresholds} />

          <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <span className="truncate">{statusMessage}</span>
            <span className="font-mono tabular-nums">
              High ≤ {thresholds.highCm} cm · Medium ≤ {thresholds.mediumCm} cm
            </span>
          </div>
        </section>

        <section className="xl:col-span-5 flex flex-col gap-6">
          {/* Direction & Alert summary */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6 flex-1">
            <div>
              <div className="text-sm font-medium text-slate-600 dark:text-slate-400">
                Detected direction
              </div>
              <div className="mt-2 flex items-center gap-3 text-slate-900 dark:text-slate-100">
                <DirectionIcon direction={packet?.direction ?? 'CLEAR'} />
                <span className="font-display text-3xl font-bold tracking-tight">
                  {packet ? DIRECTION_LABELS[packet.direction] : 'No reading'}
                </span>
              </div>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                {packet
                  ? `Status: ${packet.status} · Code: ${packet.direction}`
                  : 'Connect a device or start Demonstration Mode to receive obstacle direction.'}
              </p>
            </div>

            <div className="pt-5 border-t border-slate-200 dark:border-slate-800">
              <div className="text-sm font-medium text-slate-600 dark:text-slate-400">
                Alert level
              </div>
              <div className={`mt-2 flex items-center gap-2.5 ${alertTone}`}>
                <AlertIcon className="w-6 h-6 shrink-0" aria-hidden="true" />
                <span className="font-display text-3xl font-bold tracking-tight">
                  {packet ? ALERT_LEVEL_LABELS[packet.alert_level] : 'Standby'}
                </span>
              </div>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                {packet
                  ? packet.alert_level === 'HIGH'
                    ? 'Immediate caution recommended.'
                    : packet.alert_level === 'MEDIUM'
                      ? 'Obstacle approaching within warning zone.'
                      : 'Safe clearance based on available sensors.'
                  : 'No active alert.'}
              </p>
            </div>

            {/* Monitoring & Voice Quick Controls */}
            <div className="pt-5 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={onToggleMonitoring}
                  className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[44px] cursor-pointer"
                >
                  {isMonitoring ? (
                    <>
                      <Pause className="w-4 h-4" />
                      Pause
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" />
                      Resume
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={onToggleVoice}
                  aria-pressed={voiceEnabled}
                  className={`flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium border transition-colors min-h-[44px] cursor-pointer ${
                    voiceEnabled
                      ? 'border-sky-600 dark:border-sky-500 bg-sky-50 dark:bg-sky-950/50 text-sky-900 dark:text-sky-200'
                      : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {voiceEnabled ? (
                    <>
                      <Volume2 className="w-4 h-4" />
                      Voice On
                    </>
                  ) : (
                    <>
                      <VolumeX className="w-4 h-4" />
                      Voice Off
                    </>
                  )}
                </button>
              </div>

              <button
                type="button"
                onClick={onRepeatAlert}
                disabled={!packet}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed transition-colors min-h-[44px] cursor-pointer"
              >
                <Volume2 className="w-4 h-4" />
                Speak Current Reading
              </button>

              {lastAnnouncement && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Last spoken: “{lastAnnouncement}”
                </p>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Common Data Format inspector (expandable) */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <button
          type="button"
          onClick={() => setShowJson((prev) => !prev)}
          aria-expanded={showJson}
          className="w-full flex items-center justify-between px-6 py-4 text-left hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
        >
          <div>
            <span className="font-semibold text-sm text-slate-900 dark:text-slate-100">
              Common Data Packet (JSON)
            </span>
            <span className="ml-3 text-xs text-slate-500 dark:text-slate-400">
              {packet
                ? `Normalized from ${HARDWARE_MODE_LABELS[latestReading!.hardwareMode]}`
                : 'Shared schema across all three modes'}
            </span>
          </div>
          {showJson ? (
            <ChevronUp className="w-5 h-5 text-slate-500" />
          ) : (
            <ChevronDown className="w-5 h-5 text-slate-500" />
          )}
        </button>

        {showJson && (
          <div className="px-6 pb-5 border-t border-slate-200 dark:border-slate-800 pt-4">
            <pre className="p-4 rounded-lg bg-slate-950 text-slate-100 font-mono text-xs overflow-x-auto leading-relaxed">
              {JSON.stringify(
                packet ?? {
                  device: 'SMART_SPECTACLES',
                  left_distance: null,
                  right_distance: null,
                  front_distance: null,
                  direction: 'CLEAR',
                  alert_level: 'LOW',
                  status: 'UNKNOWN',
                  timestamp: null,
                },
                null,
                2
              )}
            </pre>
            <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
              Missing or disconnected sensors are explicitly preserved as{' '}
              <code className="font-mono">null</code> and never converted to{' '}
              <code className="font-mono">0</code>.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}

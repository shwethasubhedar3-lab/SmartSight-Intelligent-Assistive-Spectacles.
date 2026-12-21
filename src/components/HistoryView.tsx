import { useMemo, useState } from 'react';
import { Clock, Download, Trash2 } from 'lucide-react';
import { formatDateTime, formatDistance } from '../core/dataProcessor';
import type {
  AlertLevel,
  AppView,
  Direction,
  HistorySession,
} from '../types/smartsight';
import {
  ALERT_LEVEL_LABELS,
  DIRECTION_LABELS,
  HARDWARE_MODE_LABELS,
} from '../types/smartsight';

interface HistoryViewProps {
  sessions: HistorySession[];
  onClearSession: (sessionId: string) => void;
  onClearAll: () => void;
  onNavigate: (view: AppView) => void;
}

export function HistoryView({
  sessions,
  onClearSession,
  onClearAll,
  onNavigate,
}: HistoryViewProps) {
  const [selectedSessionId, setSelectedSessionId] = useState<string>('all');
  const [directionFilter, setDirectionFilter] = useState<'all' | Direction>('all');
  const [alertFilter, setAlertFilter] = useState<'all' | AlertLevel>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'hardware' | 'simulation'>('all');
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const visibleEntries = useMemo(() => {
    const sourceSessions =
      selectedSessionId === 'all'
        ? sessions
        : sessions.filter((s) => s.id === selectedSessionId);

    const flat = sourceSessions.flatMap((s) => s.entries);

    return flat.filter((entry) => {
      if (directionFilter !== 'all' && entry.direction !== directionFilter) return false;
      if (alertFilter !== 'all' && entry.alertLevel !== alertFilter) return false;
      if (sourceFilter === 'hardware' && entry.dataSource === 'simulation') return false;
      if (sourceFilter === 'simulation' && entry.dataSource !== 'simulation') return false;
      return true;
    });
  }, [sessions, selectedSessionId, directionFilter, alertFilter, sourceFilter]);

  const exportCsv = () => {
    const header = [
      'Timestamp',
      'Direction',
      'Left Distance (cm)',
      'Front Distance (cm)',
      'Right Distance (cm)',
      'Alert Level',
      'Status',
      'Hardware Mode',
      'Source',
    ];
    const rows = visibleEntries.map((e) => [
      e.timestamp,
      e.direction,
      e.leftDistance ?? '',
      e.frontDistance ?? '',
      e.rightDistance ?? '',
      e.alertLevel,
      e.status,
      HARDWARE_MODE_LABELS[e.hardwareMode],
      e.dataSource === 'simulation'
        ? 'SIMULATED'
        : e.dataSource === 'fpga_hardware'
          ? 'FPGA_HARDWARE'
          : 'HARDWARE',
    ]);
    const csv = [header, ...rows].map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `smartsight-history-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const alertTextClass = (level: AlertLevel) => {
    if (level === 'HIGH') return 'text-red-700 dark:text-red-400 font-semibold';
    if (level === 'MEDIUM') return 'text-amber-700 dark:text-amber-400 font-semibold';
    return 'text-emerald-700 dark:text-emerald-400 font-medium';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Obstacle History
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Review recorded obstacle events across sessions. Stored locally on this device.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={exportCsv}
            disabled={visibleEntries.length === 0}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 disabled:cursor-not-allowed transition-colors min-h-[44px] cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Export CSV
          </button>

          {sessions.length > 0 && !confirmClearAll && (
            <button
              type="button"
              onClick={() => setConfirmClearAll(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors min-h-[44px] cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              Clear All
            </button>
          )}

          {confirmClearAll && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onClearAll();
                  setSelectedSessionId('all');
                  setConfirmClearAll(false);
                }}
                className="px-4 py-2.5 rounded-lg text-sm font-medium bg-red-600 hover:bg-red-700 text-white min-h-[44px] cursor-pointer"
              >
                Confirm Clear
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearAll(false)}
                className="px-3 py-2.5 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 min-h-[44px] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Filters */}
      {sessions.length > 0 && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label
              htmlFor="hist-session"
              className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1"
            >
              Session
            </label>
            <select
              id="hist-session"
              value={selectedSessionId}
              onChange={(e) => setSelectedSessionId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 min-h-[40px]"
            >
              <option value="all">All sessions ({sessions.length})</option>
              {sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {formatDateTime(s.startedAt)} · {HARDWARE_MODE_LABELS[s.hardwareMode]} ({s.entries.length})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="hist-dir"
              className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1"
            >
              Direction
            </label>
            <select
              id="hist-dir"
              value={directionFilter}
              onChange={(e) => setDirectionFilter(e.target.value as 'all' | Direction)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 min-h-[40px]"
            >
              <option value="all">All directions</option>
              <option value="LEFT">Left</option>
              <option value="RIGHT">Right</option>
              <option value="FRONT">Front</option>
              <option value="BOTH">Both Sides</option>
              <option value="CLEAR">Clear Path</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="hist-alert"
              className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1"
            >
              Alert level
            </label>
            <select
              id="hist-alert"
              value={alertFilter}
              onChange={(e) => setAlertFilter(e.target.value as 'all' | AlertLevel)}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 min-h-[40px]"
            >
              <option value="all">All levels</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="hist-source"
              className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1"
            >
              Data source
            </label>
            <select
              id="hist-source"
              value={sourceFilter}
              onChange={(e) =>
                setSourceFilter(e.target.value as 'all' | 'hardware' | 'simulation')
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 min-h-[40px]"
            >
              <option value="all">All sources</option>
              <option value="hardware">Hardware / FPGA only</option>
              <option value="simulation">Simulated only</option>
            </select>
          </div>
        </section>
      )}

      {/* Selected session delete button */}
      {selectedSessionId !== 'all' && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => {
              onClearSession(selectedSessionId);
              setSelectedSessionId('all');
            }}
            className="text-xs font-medium text-red-700 dark:text-red-400 hover:underline cursor-pointer"
          >
            Remove selected session
          </button>
        </div>
      )}

      {/* Event Table or Empty State */}
      {sessions.length === 0 ? (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-14 text-center">
          <Clock className="w-8 h-8 mx-auto text-slate-400 dark:text-slate-500" />
          <h2 className="mt-3 text-lg font-semibold text-slate-900 dark:text-slate-100">
            No obstacle events recorded yet
          </h2>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Connect your Arduino Uno, ESP32, or Verilog bridge—or run a test scenario in
            Demonstration Mode—to log events here.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('demo')}
            className="mt-5 px-4 py-2.5 rounded-lg text-sm font-medium bg-sky-600 hover:bg-sky-700 text-white transition-colors min-h-[44px] cursor-pointer"
          >
            Open Demo Mode
          </button>
        </section>
      ) : visibleEntries.length === 0 ? (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-6 py-12 text-center text-sm text-slate-600 dark:text-slate-400">
          No events match the current filter selection.
        </section>
      ) : (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-3 px-4">Date & Time</th>
                  <th className="py-3 px-4">Direction</th>
                  <th className="py-3 px-4 text-right">Left</th>
                  <th className="py-3 px-4 text-right">Front</th>
                  <th className="py-3 px-4 text-right">Right</th>
                  <th className="py-3 px-4">Alert</th>
                  <th className="py-3 px-4">Hardware</th>
                  <th className="py-3 px-4">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {visibleEntries.map((entry) => (
                  <tr
                    key={entry.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {formatDateTime(entry.timestamp)}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {DIRECTION_LABELS[entry.direction]}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-right text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {formatDistance(entry.leftDistance)}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-right text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {formatDistance(entry.frontDistance)}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs tabular-nums text-right text-slate-800 dark:text-slate-200 whitespace-nowrap">
                      {formatDistance(entry.rightDistance)}
                    </td>
                    <td className={`py-3 px-4 whitespace-nowrap ${alertTextClass(entry.alertLevel)}`}>
                      {ALERT_LEVEL_LABELS[entry.alertLevel]}
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {HARDWARE_MODE_LABELS[entry.hardwareMode]}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap">
                      {entry.dataSource === 'simulation'
                        ? 'Simulated'
                        : entry.dataSource === 'fpga_hardware'
                          ? 'FPGA Bridge'
                          : 'Hardware'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}

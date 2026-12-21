import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  FlaskConical,
  MoveHorizontal,
  Play,
  Send,
  Square,
} from 'lucide-react';
import {
  deriveAlertLevel,
  deriveDirection,
  formatDistance,
} from '../core/dataProcessor';
import type { DemoInput } from '../hooks/useSmartSight';
import type {
  AlertLevel,
  AlertThresholds,
  AppView,
  HardwareMode,
} from '../types/smartsight';
import {
  ALERT_LEVEL_LABELS,
  DIRECTION_LABELS,
  HARDWARE_MODE_LABELS,
} from '../types/smartsight';

interface DemoModeViewProps {
  selectedMode: HardwareMode;
  thresholds: AlertThresholds;
  demoActive: boolean;
  onSendDemoReading: (input: DemoInput) => void;
  onStopDemo: () => void;
  onNavigate: (view: AppView) => void;
}

const PRESET_SCENARIOS: Array<{
  id: string;
  label: string;
  description: string;
  left: number | null;
  front: number | null;
  right: number | null;
  icon: typeof ArrowLeft;
}> = [
  {
    id: 'left',
    label: 'Left Obstacle',
    description: 'Close object on left (38 cm)',
    left: 38,
    front: null,
    right: 185,
    icon: ArrowLeft,
  },
  {
    id: 'right',
    label: 'Right Obstacle',
    description: 'Close object on right (35 cm)',
    left: 160,
    front: null,
    right: 35,
    icon: ArrowRight,
  },
  {
    id: 'front',
    label: 'Front Obstacle',
    description: 'Object ahead (65 cm)',
    left: 210,
    front: 65,
    right: 200,
    icon: ArrowUp,
  },
  {
    id: 'both',
    label: 'Both Sides',
    description: 'Narrow corridor (42 cm / 45 cm)',
    left: 42,
    front: null,
    right: 45,
    icon: MoveHorizontal,
  },
  {
    id: 'clear',
    label: 'Clear Path',
    description: 'All sensors above warning range',
    left: 240,
    front: 280,
    right: 230,
    icon: CheckCircle2,
  },
];

export function DemoModeView({
  selectedMode,
  thresholds,
  demoActive,
  onSendDemoReading,
  onStopDemo,
  onNavigate,
}: DemoModeViewProps) {
  const [leftVal, setLeftVal] = useState(80);
  const [rightVal, setRightVal] = useState(35);
  const [frontVal, setFrontVal] = useState(110);

  const [leftMissing, setLeftMissing] = useState(false);
  const [rightMissing, setRightMissing] = useState(false);
  const [frontMissing, setFrontMissing] = useState(true);

  const [alertOverride, setAlertOverride] = useState<'auto' | AlertLevel>('auto');
  const [autoCycle, setAutoCycle] = useState(false);
  const [cycleIndex, setCycleIndex] = useState(0);

  const effectiveLeft = leftMissing ? null : leftVal;
  const effectiveRight = rightMissing ? null : rightVal;
  const effectiveFront = frontMissing ? null : frontVal;

  const derivedDir = deriveDirection(
    effectiveLeft,
    effectiveRight,
    effectiveFront,
    thresholds
  );
  const derivedAlert = deriveAlertLevel(
    effectiveLeft,
    effectiveRight,
    effectiveFront,
    thresholds
  );
  const finalAlert = alertOverride === 'auto' ? derivedAlert : alertOverride;

  useEffect(() => {
    if (!autoCycle) return;
    const scenario = PRESET_SCENARIOS[cycleIndex % PRESET_SCENARIOS.length];
    onSendDemoReading({
      leftDistance: scenario.left,
      rightDistance: scenario.right,
      frontDistance: scenario.front,
    });
    const id = window.setInterval(() => {
      setCycleIndex((prev) => {
        const next = (prev + 1) % PRESET_SCENARIOS.length;
        const sc = PRESET_SCENARIOS[next];
        onSendDemoReading({
          leftDistance: sc.left,
          rightDistance: sc.right,
          frontDistance: sc.front,
        });
        return next;
      });
    }, 3500);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoCycle]);

  const handleApplyPreset = (preset: (typeof PRESET_SCENARIOS)[number]) => {
    setAutoCycle(false);
    setAlertOverride('auto');
    if (preset.left === null) {
      setLeftMissing(true);
    } else {
      setLeftMissing(false);
      setLeftVal(preset.left);
    }
    if (preset.front === null) {
      setFrontMissing(true);
    } else {
      setFrontMissing(false);
      setFrontVal(preset.front);
    }
    if (preset.right === null) {
      setRightMissing(true);
    } else {
      setRightMissing(false);
      setRightVal(preset.right);
    }
    onSendDemoReading({
      leftDistance: preset.left,
      rightDistance: preset.right,
      frontDistance: preset.front,
    });
  };

  const handleSendCustom = () => {
    onSendDemoReading({
      leftDistance: effectiveLeft,
      rightDistance: effectiveRight,
      frontDistance: effectiveFront,
      alertOverride: alertOverride === 'auto' ? null : alertOverride,
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Demonstration Mode
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Test the dashboard, voice announcements, and history logging without physical hardware.
            Every reading generated here is labeled <strong>SIMULATED</strong>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="px-4 py-2.5 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[44px] cursor-pointer"
          >
            View Dashboard
          </button>
          {demoActive && (
            <button
              type="button"
              onClick={() => {
                setAutoCycle(false);
                onStopDemo();
              }}
              className="px-4 py-2.5 rounded-lg text-sm font-medium bg-amber-600 hover:bg-amber-700 text-white transition-colors min-h-[44px] cursor-pointer"
            >
              Stop & Clear Demo
            </button>
          )}
        </div>
      </div>

      {/* Explicit simulation disclosure */}
      <div className="rounded-xl border border-amber-300 dark:border-amber-700/70 bg-amber-50 dark:bg-amber-950/40 px-4 py-3.5 flex items-start gap-3">
        <FlaskConical className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
        <div className="text-sm text-amber-950 dark:text-amber-200">
          <span className="font-semibold">Simulated Test Environment</span> — Tagged with active
          hardware profile <strong>{HARDWARE_MODE_LABELS[selectedMode]}</strong> so you can
          validate data normalization, voice alerts, and history sessions safely.
        </div>
      </div>

      {/* Preset Scenarios */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Quick Obstacle Scenarios
          </h2>
          <button
            type="button"
            onClick={() => setAutoCycle((prev) => !prev)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border transition-colors min-h-[44px] cursor-pointer ${
              autoCycle
                ? 'border-red-600 dark:border-red-500 bg-red-50 dark:bg-red-950/40 text-red-800 dark:text-red-300'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {autoCycle ? (
              <>
                <Square className="w-4 h-4" />
                Stop Auto-Cycle
              </>
            ) : (
              <>
                <Play className="w-4 h-4" />
                Auto-Cycle Scenarios
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {PRESET_SCENARIOS.map((preset) => {
            const Icon = preset.icon;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleApplyPreset(preset)}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-sky-500 dark:hover:border-sky-500 text-left transition-colors min-h-[44px] cursor-pointer"
              >
                <Icon className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                <div className="mt-2.5 font-semibold text-sm text-slate-900 dark:text-slate-100">
                  {preset.label}
                </div>
                <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  {preset.description}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Custom Distance Builder */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6">
        <div>
          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
            Custom Simulated Reading
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Adjust distances or mark sensors as unavailable (<code className="font-mono text-xs">null</code>)
            to verify missing values are never displayed as zero.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Left */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label
                htmlFor="demo-left"
                className="text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                Left Sensor
              </label>
              <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {formatDistance(effectiveLeft)}
              </span>
            </div>
            <input
              id="demo-left"
              type="range"
              min={5}
              max={300}
              value={leftVal}
              disabled={leftMissing}
              onChange={(e) => setLeftVal(Number(e.target.value))}
              className="w-full accent-sky-600 disabled:opacity-40"
            />
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={leftMissing}
                onChange={(e) => setLeftMissing(e.target.checked)}
                className="accent-sky-600"
              />
              Mark unavailable (null)
            </label>
          </div>

          {/* Front */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label
                htmlFor="demo-front"
                className="text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                Front Sensor
              </label>
              <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {formatDistance(effectiveFront)}
              </span>
            </div>
            <input
              id="demo-front"
              type="range"
              min={5}
              max={300}
              value={frontVal}
              disabled={frontMissing}
              onChange={(e) => setFrontVal(Number(e.target.value))}
              className="w-full accent-sky-600 disabled:opacity-40"
            />
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={frontMissing}
                onChange={(e) => setFrontMissing(e.target.checked)}
                className="accent-sky-600"
              />
              Mark unavailable (null)
            </label>
          </div>

          {/* Right */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label
                htmlFor="demo-right"
                className="text-sm font-medium text-slate-800 dark:text-slate-200"
              >
                Right Sensor
              </label>
              <span className="font-mono text-sm font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                {formatDistance(effectiveRight)}
              </span>
            </div>
            <input
              id="demo-right"
              type="range"
              min={5}
              max={300}
              value={rightVal}
              disabled={rightMissing}
              onChange={(e) => setRightVal(Number(e.target.value))}
              className="w-full accent-sky-600 disabled:opacity-40"
            />
            <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
              <input
                type="checkbox"
                checked={rightMissing}
                onChange={(e) => setRightMissing(e.target.checked)}
                className="accent-sky-600"
              />
              Mark unavailable (null)
            </label>
          </div>
        </div>

        {/* Alert level override + derived preview */}
        <div className="pt-5 border-t border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <div>
              <label
                htmlFor="demo-alert-override"
                className="text-xs font-medium text-slate-500 dark:text-slate-400 block mb-1"
              >
                Alert level
              </label>
              <select
                id="demo-alert-override"
                value={alertOverride}
                onChange={(e) => setAlertOverride(e.target.value as 'auto' | AlertLevel)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 min-h-[40px]"
              >
                <option value="auto">Auto ({ALERT_LEVEL_LABELS[derivedAlert]})</option>
                <option value="LOW">Force Low</option>
                <option value="MEDIUM">Force Medium</option>
                <option value="HIGH">Force High</option>
              </select>
            </div>

            <div className="text-sm text-slate-600 dark:text-slate-400">
              <div className="text-xs text-slate-500 dark:text-slate-400">Derived output</div>
              <div className="mt-1 font-semibold text-slate-900 dark:text-slate-100">
                {DIRECTION_LABELS[derivedDir]} · {ALERT_LEVEL_LABELS[finalAlert]} alert
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleSendCustom}
            disabled={leftMissing && rightMissing && frontMissing}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-medium bg-sky-600 hover:bg-sky-700 text-white disabled:opacity-45 disabled:cursor-not-allowed transition-colors min-h-[44px] cursor-pointer"
          >
            <Send className="w-4 h-4" />
            Send Simulated Reading
          </button>
        </div>
      </section>
    </div>
  );
}

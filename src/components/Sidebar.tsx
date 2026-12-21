import {
  Activity,
  Clock,
  FlaskConical,
  Plug,
  Settings,
  X,
} from 'lucide-react';
import type { AppView, ConnectionState, HardwareMode } from '../types/smartsight';
import { HARDWARE_MODE_LABELS } from '../types/smartsight';
import { SmartSightLogo } from './SmartSightLogo';

interface SidebarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  selectedMode: HardwareMode;
  connectionState: ConnectionState;
  demoActive: boolean;
  historyCount: number;
}

const NAV_ITEMS: Array<{
  id: AppView;
  label: string;
  icon: typeof Activity;
}> = [
  { id: 'dashboard', label: 'Dashboard', icon: Activity },
  { id: 'connections', label: 'Connections', icon: Plug },
  { id: 'demo', label: 'Demo Mode', icon: FlaskConical },
  { id: 'history', label: 'History', icon: Clock },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Sidebar({
  activeView,
  onSelectView,
  mobileOpen,
  onCloseMobile,
  selectedMode,
  connectionState,
  demoActive,
  historyCount,
}: SidebarProps) {
  const statusLabel = demoActive
    ? 'Simulated'
    : connectionState === 'connected'
      ? 'Connected'
      : connectionState === 'connecting'
        ? 'Connecting'
        : connectionState === 'reconnecting'
          ? 'Reconnecting'
          : connectionState === 'error'
            ? 'Error'
            : 'Disconnected';

  const statusTextClass = demoActive
    ? 'text-amber-700 dark:text-amber-400'
    : connectionState === 'connected'
      ? 'text-emerald-700 dark:text-emerald-400'
      : connectionState === 'error'
        ? 'text-red-700 dark:text-red-400'
        : 'text-slate-600 dark:text-slate-400';

  const navContent = (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-5 h-16 border-b border-slate-200 dark:border-slate-800 shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectView('dashboard');
            onCloseMobile();
          }}
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer"
        >
          <SmartSightLogo className="w-8 h-6 shrink-0" />
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100">
            SmartSight
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-2 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 min-h-[44px] min-w-[44px] flex items-center justify-center"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectView(item.id);
                onCloseMobile();
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between px-3.5 py-3 rounded-lg text-sm font-medium transition-colors min-h-[44px] whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'bg-sky-50 text-sky-900 dark:bg-sky-950/60 dark:text-sky-200'
                  : 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/70'
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon
                  className={`w-[18px] h-[18px] shrink-0 ${
                    isActive
                      ? 'text-sky-600 dark:text-sky-400'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                />
                <span>{item.label}</span>
              </span>
              {item.id === 'history' && historyCount > 0 && (
                <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {historyCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 text-xs space-y-1.5 shrink-0">
        <div className="text-slate-500 dark:text-slate-400">Active platform</div>
        <div className="font-semibold text-sm text-slate-900 dark:text-slate-100">
          {HARDWARE_MODE_LABELS[selectedMode]}
        </div>
        <div className={`font-medium ${statusTextClass}`}>{statusLabel}</div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 min-h-screen sticky top-0 h-screen">
        {navContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[82vw] bg-white dark:bg-slate-900 h-full border-r border-slate-200 dark:border-slate-800 z-10 shadow-xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}

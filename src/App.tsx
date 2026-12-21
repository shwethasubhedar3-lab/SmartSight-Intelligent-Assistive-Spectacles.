import { useMemo, useState } from 'react';
import { Menu, Moon, Sun } from 'lucide-react';
import { ConnectionsView } from './components/ConnectionsView';
import { DashboardView } from './components/DashboardView';
import { DemoModeView } from './components/DemoModeView';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';
import { Sidebar } from './components/Sidebar';
import { SmartSightLogo } from './components/SmartSightLogo';
import { useSmartSight } from './hooks/useSmartSight';
import type { AppView } from './types/smartsight';

export default function App() {
  const [activeView, setActiveView] = useState<AppView>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const ss = useSmartSight();

  const totalHistoryEntries = useMemo(
    () => ss.sessions.reduce((sum, s) => sum + s.entries.length, 0),
    [ss.sessions]
  );

  const isCurrentlyDark =
    ss.settings.theme === 'dark' ||
    (ss.settings.theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-color-scheme: dark)').matches);

  const toggleTheme = () => {
    ss.updateSettings((prev) => ({
      ...prev,
      theme: isCurrentlyDark ? 'light' : 'dark',
    }));
  };

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        selectedMode={ss.settings.selectedMode}
        connectionState={ss.connectionState}
        demoActive={ss.demoActive}
        historyCount={totalHistoryEntries}
      />

      <div className="flex-1 flex flex-col min-w-0">
        {/* Compact responsive top header (<= 64px, mobile-friendly) */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 min-h-[44px] min-w-[44px] flex items-center justify-center cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="flex items-center gap-2 lg:hidden min-w-0">
              <SmartSightLogo className="w-7 h-5 shrink-0" />
              <span className="font-display font-bold text-base truncate">
                SmartSight
              </span>
            </div>

            <span className="hidden lg:inline text-sm text-slate-600 dark:text-slate-400 whitespace-nowrap">
              Intelligent Assistive Spectacles
            </span>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isCurrentlyDark ? 'Switch to light theme' : 'Switch to dark theme'}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[40px] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isCurrentlyDark ? (
              <>
                <Sun className="w-4 h-4" />
                <span className="hidden sm:inline">Light</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4" />
                <span className="hidden sm:inline">Dark</span>
              </>
            )}
          </button>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {activeView === 'dashboard' && (
            <DashboardView
              selectedMode={ss.settings.selectedMode}
              connectionState={ss.connectionState}
              statusMessage={ss.statusMessage}
              activeTransportLabel={ss.activeTransportLabel}
              demoActive={ss.demoActive}
              isMonitoring={ss.isMonitoring}
              onToggleMonitoring={() => ss.setIsMonitoring((p) => !p)}
              latestReading={ss.latestReading}
              lastError={ss.lastError}
              onClearError={ss.clearError}
              voiceEnabled={ss.settings.voice.enabled}
              onToggleVoice={() =>
                ss.updateSettings((prev) => ({
                  ...prev,
                  voice: { ...prev.voice, enabled: !prev.voice.enabled },
                }))
              }
              lastAnnouncement={ss.lastAnnouncement}
              onRepeatAlert={ss.repeatLastAnnouncement}
              thresholds={ss.settings.thresholds}
              onConnect={() => void ss.connectActive()}
              onDisconnect={() => void ss.disconnectActive()}
              onStopDemo={ss.stopDemoMode}
              onNavigate={setActiveView}
            />
          )}

          {activeView === 'connections' && (
            <ConnectionsView
              settings={ss.settings}
              onUpdateSettings={ss.updateSettings}
              connectionState={ss.connectionState}
              statusMessage={ss.statusMessage}
              lastError={ss.lastError}
              onClearError={ss.clearError}
              onSelectMode={(mode) => void ss.selectMode(mode)}
              onConnect={() => void ss.connectActive()}
              onDisconnect={() => void ss.disconnectActive()}
              onSendVerilogLine={ss.sendVerilogBridgeLine}
            />
          )}

          {activeView === 'demo' && (
            <DemoModeView
              selectedMode={ss.settings.selectedMode}
              thresholds={ss.settings.thresholds}
              demoActive={ss.demoActive}
              onSendDemoReading={ss.sendDemoReading}
              onStopDemo={ss.stopDemoMode}
              onNavigate={setActiveView}
            />
          )}

          {activeView === 'history' && (
            <HistoryView
              sessions={ss.sessions}
              onClearSession={ss.clearSessionHistory}
              onClearAll={ss.clearAllHistory}
              onNavigate={setActiveView}
            />
          )}

          {activeView === 'settings' && (
            <SettingsView
              settings={ss.settings}
              onUpdateSettings={ss.updateSettings}
              connectionState={ss.connectionState}
              activeTransportLabel={ss.activeTransportLabel}
              onSelectMode={(mode) => void ss.selectMode(mode)}
              onTestVoice={ss.speakTestVoice}
              onNavigate={setActiveView}
            />
          )}
        </main>
      </div>
    </div>
  );
}

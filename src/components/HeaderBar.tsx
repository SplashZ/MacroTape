import React, { useEffect, useState } from 'react';
import {
  Bell,
  Languages,
  Maximize2,
  Minimize2,
  Moon,
  Plus,
  RefreshCw,
  Settings,
  Sun,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { ColorScheme, DensityMode, Lang, SnapshotPayload, ThemeMode } from '../types';
import { getGlobalSessionStatus } from '../utils/format';
import { TEXT, translateSource } from '../utils/i18n';
import { MacroTapeLogo } from './MacroTapeLogo';

interface HeaderBarProps {
  lang: Lang;
  connected: boolean;
  refreshing: boolean;
  serverTime?: number;
  proxyInfo?: SnapshotPayload['proxyInfo'];
  theme: ThemeMode;
  colorScheme: ColorScheme;
  density: DensityMode;
  activeAlertCount: number;
  unreadEventCount: number;
  onToggleLang: () => void;
  onToggleTheme: () => void;
  onToggleColorScheme: () => void;
  onToggleDensity: () => void;
  onOpenAdd: () => void;
  onOpenAlerts: () => void;
  onOpenSettings: () => void;
  onRefresh: () => void;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  lang,
  connected,
  refreshing,
  serverTime,
  proxyInfo,
  theme,
  colorScheme,
  density,
  activeAlertCount,
  unreadEventCount,
  onToggleLang,
  onToggleTheme,
  onToggleColorScheme,
  onToggleDensity,
  onOpenAdd,
  onOpenAlerts,
  onOpenSettings,
  onRefresh,
}) => {
  const [clock, setClock] = useState(() => new Date());
  const t = TEXT[lang];

  useEffect(() => {
    const timer = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  const sessions = getGlobalSessionStatus(clock, lang);
  const timeStr = clock.toLocaleTimeString('en-GB', { hour12: false });
  const updatedStr = serverTime
    ? new Date(serverTime).toLocaleTimeString('en-GB', { hour12: false })
    : '--:--:--';
  const cryptoSrc = translateSource(proxyInfo?.cryptoSource, lang);

  return (
    <header
      className="h-10 xl:h-11 shrink-0 px-2.5 xl:px-3.5 flex items-center justify-between gap-2 border-b"
      style={{
        backgroundColor: 'var(--bg-card)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Left: Brand & Global Sessions */}
      <div className="flex items-center gap-2.5 xl:gap-3.5 min-w-0">
        <div className="flex items-center gap-1.5 shrink-0">
          <MacroTapeLogo className="w-6 h-6 xl:w-6.5 xl:h-6.5 shadow-sm rounded-md" />
          <span className="font-bold text-sm tracking-tight">
            Macro<span className="text-sky-400">Tape</span>
          </span>
          <span className="hidden 2xl:inline-block text-[10px] px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-400 font-medium">
            {t.brandTagline}
          </span>
        </div>

        <div className="hidden md:flex items-center gap-1.5 pl-2 border-l" style={{ borderColor: 'var(--border-subtle)' }}>
          {sessions.map((s) => (
            <span
              key={s.label}
              className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded"
              style={{
                backgroundColor: s.open ? 'rgba(16,185,129,0.1)' : 'transparent',
                color: s.open ? 'var(--text-primary)' : 'var(--text-muted)',
              }}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full ${s.open ? 'bg-emerald-400' : 'bg-slate-500/60'}`}
              />
              {s.label}
            </span>
          ))}
        </div>
      </div>

      {/* Right: Controls */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Add / Search Symbol */}
        <button
          onClick={onOpenAdd}
          title={t.addSymbolTooltip}
          className="h-7 px-2 xl:px-2.5 rounded-md text-xs font-medium flex items-center gap-1 border cursor-pointer transition-colors hover:border-sky-500/60"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          <Plus className="w-3.5 h-3.5 text-sky-400" />
          <span>{t.addSymbol}</span>
          <kbd className="hidden 2xl:inline text-[10px] opacity-60 font-mono-num">Ctrl+K</kbd>
        </button>

        {/* CN/US Color Toggle */}
        <button
          onClick={onToggleColorScheme}
          title={t.colorTooltip}
          className="h-7 px-2 rounded-md text-[11px] font-medium flex items-center gap-1 border cursor-pointer transition-colors"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <span
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: colorScheme === 'cn' ? '#f43f5e' : '#10b981' }}
          />
          <span>{colorScheme === 'cn' ? t.colorCn : t.colorUs}</span>
        </button>

        {/* Language Toggle (中文 / EN) */}
        <button
          onClick={onToggleLang}
          title={t.langSwitchTooltip}
          className="h-7 px-2 rounded-md text-[11px] font-medium flex items-center gap-1 border cursor-pointer transition-colors hover:border-sky-500/50"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          <Languages className="w-3.5 h-3.5 text-sky-400" />
          <span className="font-mono-num">{lang === 'zh' ? 'EN' : '中文'}</span>
        </button>

        {/* Fit / Spacious Density */}
        <button
          onClick={onToggleDensity}
          title={density === 'fit' ? t.fitTooltip : t.spaciousTooltip}
          className="h-7 px-2 rounded-md text-[11px] font-medium flex items-center gap-1 border cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          {density === 'fit' ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          <span className="hidden xl:inline">{density === 'fit' ? t.fitMode : t.spaciousMode}</span>
        </button>

        {/* Theme */}
        <button
          onClick={onToggleTheme}
          title={t.themeTooltip}
          className="h-7 w-7 rounded-md flex items-center justify-center border cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-indigo-500" />}
        </button>

        {/* Alerts */}
        <button
          onClick={onOpenAlerts}
          title={t.alertsTooltip}
          className="relative h-7 px-2 rounded-md flex items-center gap-1 border cursor-pointer text-[11px]"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: unreadEventCount > 0 ? 'rgba(245, 158, 11, 0.6)' : 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <Bell className={`w-3.5 h-3.5 ${unreadEventCount > 0 ? 'text-amber-400' : ''}`} />
          <span className="font-mono-num">{activeAlertCount}</span>
          {unreadEventCount > 0 && (
            <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-amber-400 animate-ping" />
          )}
        </button>

        {/* Proxy & Source Settings */}
        <button
          onClick={onOpenSettings}
          title={t.settingsTooltip}
          className="h-7 px-2 rounded-md flex items-center gap-1.5 border cursor-pointer text-[11px]"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          {connected ? (
            <Wifi className="w-3.5 h-3.5 text-emerald-400" />
          ) : (
            <WifiOff className="w-3.5 h-3.5 text-rose-400" />
          )}
          <span className="hidden xl:inline max-w-[115px] truncate">
            {proxyInfo?.activeProxy
              ? `${t.proxyPrefix}·${cryptoSrc}`
              : `${t.directPrefix}·${cryptoSrc || t.loading}`}
          </span>
          <Settings className="w-3 h-3 opacity-70" />
        </button>

        {/* Refresh + Clock */}
        <button
          onClick={onRefresh}
          title={`${t.refreshTooltip} ${updatedStr})`}
          className="h-7 px-2 rounded-md flex items-center gap-1.5 border cursor-pointer text-[11px] font-mono-num"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-secondary)',
          }}
        >
          <RefreshCw className={`w-3 h-3 ${refreshing ? 'animate-spin text-sky-400' : ''}`} />
          <span className="hidden sm:inline">{timeStr}</span>
        </button>
      </div>
    </header>
  );
};

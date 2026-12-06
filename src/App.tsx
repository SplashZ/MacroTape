import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Plus, X } from 'lucide-react';
import { DEFAULT_ASSETS } from '../server/catalog';
import { AddSymbolModal } from './components/AddSymbolModal';
import { AlertsDrawer } from './components/AlertsDrawer';
import { AssetCard } from './components/AssetCard';
import { ChartModal, type ChartTarget } from './components/ChartModal';
import { HeaderBar } from './components/HeaderBar';
import { SettingsModal } from './components/SettingsModal';
import { TreasuryCurveCard } from './components/TreasuryCurveCard';
import { useAlerts } from './hooks/useAlerts';
import { useMarketStream } from './hooks/useMarketStream';
import type {
  AssetDefinition,
  AssetGroup,
  ColorScheme,
  DensityMode,
  Lang,
  ThemeMode,
  TreasuryTenorPoint,
} from './types';
import { getAssetDisplayName, loadLang, saveLang, TEXT, translateSource } from './utils/i18n';
import {
  loadColorScheme,
  loadDensity,
  loadTheme,
  loadWatchlist,
  saveColorScheme,
  saveDensity,
  saveTheme,
  saveWatchlist,
} from './utils/storage';

const SectionLabel: React.FC<{ title: string; subtitle?: string; badge?: string; addTip?: string; onAdd?: () => void }> = ({
  title,
  subtitle,
  badge,
  addTip,
  onAdd,
}) => (
  <div className="flex items-center justify-between gap-2 mb-1 shrink-0 px-0.5">
    <div className="flex items-center gap-1.5 min-w-0">
      <span className="text-[10px] xl:text-[11px] font-bold tracking-wider uppercase opacity-75 truncate">
        {title}
      </span>
      {subtitle && (
        <span className="hidden 2xl:inline text-[10px] font-mono-num opacity-45 truncate">
          {subtitle}
        </span>
      )}
    </div>
    <div className="flex items-center gap-1.5 shrink-0">
      {badge && (
        <span className="text-[10px] font-mono-num px-1.5 py-0.2 rounded bg-sky-500/12 text-sky-400">
          {badge}
        </span>
      )}
      {onAdd && (
        <button
          onClick={onAdd}
          title={addTip}
          className="opacity-45 hover:opacity-100 p-0.5 rounded hover:bg-slate-500/20 cursor-pointer"
        >
          <Plus className="w-3 h-3" />
        </button>
      )}
    </div>
  </div>
);

export function App() {
  const [watchlist, setWatchlist] = useState<AssetDefinition[]>(() => loadWatchlist() ?? DEFAULT_ASSETS);
  const [lang, setLang] = useState<Lang>(() => loadLang());
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [colorScheme, setColorScheme] = useState<ColorScheme>(() => loadColorScheme());
  const [density, setDensity] = useState<DensityMode>(() => loadDensity());

  const [chartTarget, setChartTarget] = useState<ChartTarget | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [alertTargetAssetId, setAlertTargetAssetId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);

  const t = TEXT[lang];
  const { snapshot, connected, refreshing, tickFlashes, manualRefresh } = useMarketStream(watchlist);
  const { rules, events, activeToast, addRule, toggleRule, removeRule, clearEvents, dismissToast } =
    useAlerts(snapshot?.quotes, lang);

  // Apply theme, color convention & document language/title
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', theme === 'dark');
    root.setAttribute('data-color-scheme', colorScheme);
    saveTheme(theme);
    saveColorScheme(colorScheme);
  }, [theme, colorScheme]);

  useEffect(() => {
    document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
    document.title = TEXT[lang].docTitle;
    saveLang(lang);
  }, [lang]);

  useEffect(() => {
    saveDensity(density);
  }, [density]);

  useEffect(() => {
    saveWatchlist(watchlist);
  }, [watchlist]);

  // Global keyboard shortcuts: Ctrl+K to search/add, Esc to close modals
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAddOpen(true);
      } else if (e.key === 'Escape') {
        setChartTarget(null);
        setAddOpen(false);
        setAlertsOpen(false);
        setSettingsOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const grouped = useMemo(() => {
    const map: Record<AssetGroup, AssetDefinition[]> = {
      commodities: [],
      fx: [],
      indices: [],
      semis: [],
      crypto: [],
      custom: [],
    };
    for (const a of watchlist) {
      (map[a.group] ?? map.custom).push(a);
    }
    return map;
  }, [watchlist]);

  const existingIds = useMemo(() => new Set(watchlist.map((a) => a.id)), [watchlist]);
  const existingCodes = useMemo(() => new Set(watchlist.map((a) => a.providerCode)), [watchlist]);
  const alertedAssetIds = useMemo(
    () => new Set(rules.filter((r) => r.enabled).map((r) => r.assetId)),
    [rules]
  );

  const handleAddAsset = useCallback((asset: AssetDefinition) => {
    setWatchlist((prev) => {
      if (prev.some((p) => p.providerCode === asset.providerCode)) return prev;
      return [...prev, asset];
    });
  }, []);

  const handleRemoveAsset = useCallback((id: string) => {
    setWatchlist((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const handleDropOnCard = useCallback(
    (targetId: string) => {
      if (!dragId || dragId === targetId) return;
      setWatchlist((prev) => {
        const fromIdx = prev.findIndex((a) => a.id === dragId);
        const toIdx = prev.findIndex((a) => a.id === targetId);
        if (fromIdx === -1 || toIdx === -1) return prev;
        const next = [...prev];
        const [moved] = next.splice(fromIdx, 1);
        moved.group = prev[toIdx].group;
        next.splice(toIdx, 0, moved);
        return next;
      });
      setDragId(null);
    },
    [dragId]
  );

  const handleSelectAsset = useCallback(
    (asset: AssetDefinition) => {
      setChartTarget({
        id: asset.id,
        name: getAssetDisplayName(asset, lang),
        shortCode: asset.shortCode,
        provider: asset.provider,
        providerCode: asset.providerCode,
        decimals: asset.decimals,
        currency: asset.currency,
        quote: snapshot?.quotes[asset.id],
      });
    },
    [snapshot?.quotes, lang]
  );

  const handleSelectTenor = useCallback(
    (pt: TreasuryTenorPoint) => {
      const isWscn = pt.providerCode.includes('.OTC');
      const title = TEXT[lang].treasuryModalName(pt.tenor);
      setChartTarget({
        id: `us_bond_${pt.tenor}`,
        name: title,
        shortCode: `US${pt.tenor}`,
        provider: isWscn ? 'wscn' : 'eastmoney',
        providerCode: pt.providerCode,
        decimals: 3,
        isYield: true,
        quote:
          pt.yield !== null
            ? {
                id: `us_bond_${pt.tenor}`,
                name: title,
                shortCode: `US${pt.tenor}`,
                group: 'fx',
                provider: isWscn ? 'wscn' : 'eastmoney',
                providerCode: pt.providerCode,
                price: pt.yield,
                prevClose: pt.prevYield,
                change: pt.changeBp !== null ? pt.changeBp / 100 : null,
                changePct: pt.changePct,
                high: null,
                low: null,
                decimals: 3,
                status: 'open',
                source: pt.source,
                updatedAt: Date.now(),
                sparkline: pt.sparkline,
              }
            : undefined,
      });
    },
    [lang]
  );

  const renderCard = (asset: AssetDefinition, compact = false) => (
    <AssetCard
      key={asset.id}
      lang={lang}
      asset={asset}
      quote={snapshot?.quotes[asset.id]}
      flash={tickFlashes[asset.id]}
      hasAlert={alertedAssetIds.has(asset.id)}
      compact={compact}
      onClick={() => handleSelectAsset(asset)}
      onQuickAlert={(e) => {
        e.stopPropagation();
        setAlertTargetAssetId(asset.id);
        setAlertsOpen(true);
      }}
      onRemove={(e) => {
        e.stopPropagation();
        handleRemoveAsset(asset.id);
      }}
      onDragStart={() => setDragId(asset.id)}
      onDragOver={(e) => e.preventDefault()}
      onDrop={() => handleDropOnCard(asset.id)}
    />
  );

  const isFit = density === 'fit';
  const hasCustomGroup = grouped.custom.length > 0;

  return (
    <div
      className={`w-screen flex flex-col ${
        isFit ? 'h-screen overflow-hidden' : 'min-h-screen overflow-y-auto'
      }`}
      style={{ backgroundColor: 'var(--bg-app)' }}
    >
      <HeaderBar
        lang={lang}
        connected={connected}
        refreshing={refreshing}
        serverTime={snapshot?.serverTime}
        proxyInfo={snapshot?.proxyInfo}
        theme={theme}
        colorScheme={colorScheme}
        density={density}
        activeAlertCount={rules.filter((r) => r.enabled).length}
        unreadEventCount={events.length}
        onToggleLang={() => setLang((l) => (l === 'zh' ? 'en' : 'zh'))}
        onToggleTheme={() => setTheme((th) => (th === 'dark' ? 'light' : 'dark'))}
        onToggleColorScheme={() => setColorScheme((c) => (c === 'cn' ? 'us' : 'cn'))}
        onToggleDensity={() => setDensity((d) => (d === 'fit' ? 'spacious' : 'fit'))}
        onOpenAdd={() => setAddOpen(true)}
        onOpenAlerts={() => {
          setAlertTargetAssetId(null);
          setAlertsOpen(true);
        }}
        onOpenSettings={() => setSettingsOpen(true)}
        onRefresh={manualRefresh}
      />

      {/* Active Alert Toast */}
      {activeToast && (
        <div className="fixed bottom-4 right-4 z-40 max-w-sm rounded-lg border border-amber-500/50 bg-slate-900/95 text-amber-200 shadow-2xl px-3.5 py-2.5 flex items-center gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <div className="text-xs leading-snug flex-1">{activeToast.message}</div>
          <button onClick={dismissToast} className="p-0.5 hover:bg-white/10 rounded cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Responsive Bento Workspace */}
      <main
        className={`flex-1 p-2 xl:p-2.5 flex flex-col gap-2 xl:gap-2.5 ${
          isFit ? 'min-h-0 overflow-hidden' : 'gap-3 pb-6'
        }`}
      >
        {/* BAND 1: US Treasury Yield Curve (Left 5 cols) + Commodities & FX/VIX (Right 7 cols) */}
        <section
          className={`grid grid-cols-12 gap-2 xl:gap-2.5 ${
            isFit ? 'flex-[41] min-h-0' : 'min-h-[300px]'
          }`}
        >
          <div className="col-span-12 lg:col-span-5 min-h-0 h-full">
            <TreasuryCurveCard
              lang={lang}
              treasury={snapshot?.treasury}
              theme={theme}
              colorScheme={colorScheme}
              onSelectTenor={handleSelectTenor}
            />
          </div>

          <div className="col-span-12 lg:col-span-7 min-h-0 flex flex-col gap-2">
            {/* Commodities Row */}
            <div className="flex-1 min-h-0 flex flex-col">
              <SectionLabel
                title={t.secCommodities}
                subtitle={lang === 'zh' ? 'COMMODITIES' : undefined}
                addTip={t.addSymbol}
                onAdd={() => setAddOpen(true)}
              />
              <div
                className="flex-1 min-h-0 grid gap-1.5 xl:gap-2"
                style={{
                  gridTemplateColumns: `repeat(${Math.max(1, grouped.commodities.length)}, minmax(0, 1fr))`,
                }}
              >
                {grouped.commodities.map((a) => renderCard(a, isFit))}
              </div>
            </div>

            {/* FX & Sentiment Row */}
            <div className="flex-1 min-h-0 flex flex-col">
              <SectionLabel
                title={t.secFx}
                subtitle={lang === 'zh' ? 'FX & VOLATILITY' : undefined}
                addTip={t.addSymbol}
                onAdd={() => setAddOpen(true)}
              />
              <div
                className="flex-1 min-h-0 grid gap-1.5 xl:gap-2"
                style={{
                  gridTemplateColumns: `repeat(${Math.max(1, grouped.fx.length)}, minmax(0, 1fr))`,
                }}
              >
                {grouped.fx.map((a) => renderCard(a, isFit))}
              </div>
            </div>
          </div>
        </section>

        {/* BAND 2: Global Indices & China Anchors */}
        <section
          className={`flex flex-col ${isFit ? 'flex-[29] min-h-0' : 'min-h-[175px]'}`}
        >
          <SectionLabel
            title={t.secIndices}
            subtitle={lang === 'zh' ? 'GLOBAL INDICES & CHINA BENCHMARKS' : undefined}
            addTip={t.addSymbol}
            onAdd={() => setAddOpen(true)}
          />
          <div
            className="flex-1 min-h-0 grid gap-1.5 xl:gap-2"
            style={{
              gridTemplateColumns: `repeat(${Math.max(1, grouped.indices.length)}, minmax(0, 1fr))`,
            }}
          >
            {grouped.indices.map((a) => renderCard(a, false))}
          </div>
        </section>

        {/* BAND 3: AI & Semiconductors (Left 8 cols) + Crypto 24/7 (Right 4 cols) */}
        <section
          className={`grid grid-cols-12 gap-2 xl:gap-2.5 ${
            isFit ? 'flex-[30] min-h-0' : 'min-h-[175px]'
          }`}
        >
          <div className="col-span-12 lg:col-span-8 min-h-0 flex flex-col">
            <SectionLabel
              title={t.secSemis}
              subtitle={lang === 'zh' ? 'SEMICONDUCTORS & HBM MEMORY' : undefined}
              addTip={t.addSymbol}
              onAdd={() => setAddOpen(true)}
            />
            <div
              className="flex-1 min-h-0 grid gap-1.5 xl:gap-2"
              style={{
                gridTemplateColumns: `repeat(${Math.max(1, grouped.semis.length)}, minmax(0, 1fr))`,
              }}
            >
              {grouped.semis.map((a) => renderCard(a, false))}
            </div>
          </div>

          <div className="col-span-12 lg:col-span-4 min-h-0 flex flex-col">
            <SectionLabel
              title={t.secCrypto}
              subtitle={lang === 'zh' ? 'GLOBAL LIQUIDITY BAROMETER' : undefined}
              badge={translateSource(snapshot?.proxyInfo?.cryptoSource, lang)}
              addTip={t.addSymbol}
              onAdd={() => setAddOpen(true)}
            />
            <div
              className="flex-1 min-h-0 grid gap-1.5 xl:gap-2"
              style={{
                gridTemplateColumns: `repeat(${Math.max(1, grouped.crypto.length)}, minmax(0, 1fr))`,
              }}
            >
              {grouped.crypto.map((a) => renderCard(a, false))}
            </div>
          </div>
        </section>

        {/* Optional Custom Extension Band if user adds items to 'custom' */}
        {hasCustomGroup && (
          <section className={`flex flex-col ${isFit ? 'flex-[22] min-h-0' : 'min-h-[150px]'}`}>
            <SectionLabel
              title={t.secCustom}
              subtitle={lang === 'zh' ? 'CUSTOM WATCHLIST' : undefined}
              addTip={t.addSymbol}
              onAdd={() => setAddOpen(true)}
            />
            <div
              className="flex-1 min-h-0 grid gap-1.5 xl:gap-2"
              style={{
                gridTemplateColumns: `repeat(${Math.min(6, Math.max(1, grouped.custom.length))}, minmax(0, 1fr))`,
              }}
            >
              {grouped.custom.map((a) => renderCard(a, isFit))}
            </div>
          </section>
        )}
      </main>

      {/* Interactive Modals & Drawers */}
      <ChartModal
        lang={lang}
        target={chartTarget}
        theme={theme}
        colorScheme={colorScheme}
        onClose={() => setChartTarget(null)}
        onQuickAlert={(target) => {
          setChartTarget(null);
          setAlertTargetAssetId(target.id);
          setAlertsOpen(true);
        }}
      />

      <AddSymbolModal
        lang={lang}
        open={addOpen}
        existingIds={existingIds}
        existingCodes={existingCodes}
        onClose={() => setAddOpen(false)}
        onAdd={handleAddAsset}
      />

      <AlertsDrawer
        lang={lang}
        open={alertsOpen}
        initialAssetId={alertTargetAssetId}
        watchlist={watchlist}
        quotes={snapshot?.quotes}
        rules={rules}
        events={events}
        onClose={() => setAlertsOpen(false)}
        onAddRule={addRule}
        onToggleRule={toggleRule}
        onRemoveRule={removeRule}
        onClearEvents={clearEvents}
      />

      <SettingsModal
        lang={lang}
        open={settingsOpen}
        proxyInfo={snapshot?.proxyInfo}
        onClose={() => setSettingsOpen(false)}
        onResetWatchlist={() => setWatchlist(DEFAULT_ASSETS)}
      />
    </div>
  );
}

export default App;

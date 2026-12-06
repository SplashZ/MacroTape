import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Cpu, Layers, Plus, RotateCcw, X } from 'lucide-react';
import { DEFAULT_ASSETS } from '../server/catalog';
import { AiSpotGrid } from './components/AiSpotGrid';
import { AssetCard } from './components/AssetCard';
import type { ChartTarget } from './components/ChartModal';
import { HeaderBar } from './components/HeaderBar';
import { TreasuryCurveCard } from './components/TreasuryCurveCard';
import { useAlerts } from './hooks/useAlerts';
import { useMarketStream } from './hooks/useMarketStream';
import type {
  AiChainMetricId,
  AssetDefinition,
  AssetGroup,
  ColorScheme,
  DensityMode,
  Lang,
  QuoteData,
  ThemeMode,
  TreasuryTenorPoint,
} from './types';
import { formatPct, formatPrice, getDirection } from './utils/format';

// Lazy-load modals & drawers so initial paint downloads zero modal/ECharts code
const ChartModal = lazy(() =>
  import('./components/ChartModal').then((m) => ({ default: m.ChartModal }))
);
const AiSpotDetailModal = lazy(() =>
  import('./components/AiSpotDetailModal').then((m) => ({ default: m.AiSpotDetailModal }))
);
const AddSymbolModal = lazy(() =>
  import('./components/AddSymbolModal').then((m) => ({ default: m.AddSymbolModal }))
);
const AlertsDrawer = lazy(() =>
  import('./components/AlertsDrawer').then((m) => ({ default: m.AlertsDrawer }))
);
const SettingsModal = lazy(() =>
  import('./components/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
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
  const [aiSpotDetailId, setAiSpotDetailId] = useState<AiChainMetricId | null>(null);
  const [semisView, setSemisView] = useState<'equities' | 'spot'>(() => {
    return (localStorage.getItem('mt_semis_view_v1') as 'equities' | 'spot') || 'equities';
  });
  const [addOpen, setAddOpen] = useState(false);
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [alertTargetAssetId, setAlertTargetAssetId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [undoRemove, setUndoRemove] = useState<{ asset: AssetDefinition; index: number } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const t = TEXT[lang];
  const { snapshot, connected, refreshing, tickFlashes, manualRefresh } = useMarketStream(watchlist);
  const { rules, events, activeToast, addRule, toggleRule, removeRule, clearEvents, dismissToast } =
    useAlerts(snapshot?.quotes, lang, snapshot?.aiChain);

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

  useEffect(() => {
    localStorage.setItem('mt_semis_view_v1', semisView);
  }, [semisView]);

  // Global keyboard shortcuts: Ctrl+K to search/add, Esc to close modals
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setAddOpen(true);
      } else if (e.key === 'Escape') {
        setChartTarget(null);
        setAiSpotDetailId(null);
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

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    };
  }, []);

  const handleAddAsset = useCallback((asset: AssetDefinition) => {
    setWatchlist((prev) => {
      if (prev.some((p) => p.providerCode === asset.providerCode)) return prev;
      return [...prev, asset];
    });
  }, []);

  const handleRemoveAsset = useCallback((id: string) => {
    setWatchlist((prev) => {
      const idx = prev.findIndex((p) => p.id === id);
      if (idx === -1) return prev;
      const removed = prev[idx];
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      setUndoRemove({ asset: removed, index: idx });
      undoTimerRef.current = setTimeout(() => {
        setUndoRemove(null);
      }, 5000);
      return prev.filter((p) => p.id !== id);
    });
  }, []);

  const handleUndoRemove = useCallback(() => {
    if (!undoRemove) return;
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    const { asset, index } = undoRemove;
    setWatchlist((prev) => {
      if (prev.some((p) => p.id === asset.id)) return prev;
      const next = [...prev];
      next.splice(Math.min(index, next.length), 0, asset);
      return next;
    });
    setUndoRemove(null);
  }, [undoRemove]);

  const handleCardQuickAlert = useCallback((id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setAlertTargetAssetId(id);
    setAlertsOpen(true);
  }, []);

  const handleCardRemove = useCallback(
    (id: string, e: React.MouseEvent) => {
      e.stopPropagation();
      handleRemoveAsset(id);
    },
    [handleRemoveAsset]
  );

  const handleDragStart = useCallback((id: string) => {
    setDragId(id);
  }, []);

  const handleDragEnter = useCallback((id: string) => {
    setDragOverId((prev) => (prev === id ? prev : id));
  }, []);

  const handleDragEnd = useCallback(() => {
    setDragId(null);
    setDragOverId(null);
  }, []);

  const handleDropOnCard = useCallback((targetId: string) => {
    setDragId((currentDragId) => {
      if (!currentDragId || currentDragId === targetId) return null;
      setWatchlist((prev) => {
        const fromIdx = prev.findIndex((a) => a.id === currentDragId);
        const toIdx = prev.findIndex((a) => a.id === targetId);
        if (fromIdx === -1 || toIdx === -1) return prev;
        const next = [...prev];
        const [moved] = next.splice(fromIdx, 1);
        next.splice(toIdx, 0, { ...moved, group: prev[toIdx].group });
        return next;
      });
      return null;
    });
    setDragOverId(null);
  }, []);

  const quotesRef = useRef(snapshot?.quotes);
  quotesRef.current = snapshot?.quotes;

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
        quote: quotesRef.current?.[asset.id],
      });
    },
    [lang]
  );

  const handleSelectAiMetric = useCallback((id: AiChainMetricId) => {
    setAiSpotDetailId(id);
  }, []);

  const handleAiQuickAlert = useCallback((id: AiChainMetricId, e: React.MouseEvent) => {
    e.stopPropagation();
    setAlertTargetAssetId(id);
    setAlertsOpen(true);
  }, []);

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
      isDragging={dragId === asset.id}
      isDragOver={dragOverId === asset.id && dragId !== null && dragId !== asset.id}
      onSelect={handleSelectAsset}
      onQuickAlert={handleCardQuickAlert}
      onRemove={handleCardRemove}
      onDragStart={handleDragStart}
      onDragEnter={handleDragEnter}
      onDragEnd={handleDragEnd}
      onDrop={handleDropOnCard}
    />
  );

  const isFit = density === 'fit';
  const hasCustomGroup = grouped.custom.length > 0;
  const aiMetricsById = useMemo(() => {
    const map = new Map<AiChainMetricId, NonNullable<typeof snapshot>['aiChain'] extends infer S ? S extends { metrics: Array<infer M> } ? M : never : never>();
    for (const m of snapshot?.aiChain?.metrics ?? []) {
      map.set(m.id, m);
    }
    return map;
  }, [snapshot?.aiChain]);
  const h100Pill = aiMetricsById.get('ai_h100');
  const dxiPill = aiMetricsById.get('ai_dxi');
  const tokenPill = aiMetricsById.get('ai_token_flagship');
  const aiFeeds = snapshot?.aiChain?.feeds;
  const aiFeedsAllLive = Boolean(aiFeeds?.compute.ok && aiFeeds?.memory.ok && aiFeeds?.token.ok);
  const aiFeedsAnyLive = Boolean(aiFeeds?.compute.ok || aiFeeds?.memory.ok || aiFeeds?.token.ok);

  // Live quote passed to open ChartModal so price/delta stay live-updating
  const liveChartQuote = useMemo<QuoteData | undefined>(() => {
    if (!chartTarget) return undefined;
    if (chartTarget.isYield && chartTarget.id.startsWith('us_bond_')) {
      const tenorKey = chartTarget.id.replace('us_bond_', '');
      const pt = snapshot?.treasury.tenors.find((item) => item.tenor === tenorKey);
      if (!pt || pt.yield === null) return chartTarget.quote;
      return {
        ...(chartTarget.quote ?? {
          id: chartTarget.id,
          name: chartTarget.name,
          shortCode: chartTarget.shortCode,
          group: 'fx' as const,
          provider: chartTarget.provider,
          providerCode: chartTarget.providerCode,
          high: null,
          low: null,
          decimals: 3,
          status: 'open' as const,
          source: pt.source,
          updatedAt: Date.now(),
          sparkline: pt.sparkline,
        }),
        price: pt.yield,
        prevClose: pt.prevYield,
        change: pt.changeBp !== null ? pt.changeBp / 100 : null,
        changePct: pt.changePct,
      };
    }
    return snapshot?.quotes[chartTarget.id] ?? chartTarget.quote;
  }, [chartTarget, snapshot?.quotes, snapshot?.treasury]);

  const colsFor = (len: number, spaciousCap: number) =>
    isFit ? Math.max(1, len) : Math.min(spaciousCap, Math.max(1, len));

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

      {/* Active Alert & Undo Remove Toasts */}
      <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2">
        {undoRemove && (
          <div
            className="rounded-lg border shadow-2xl px-3.5 py-2 flex items-center gap-2.5 text-xs"
            style={{
              backgroundColor: 'var(--bg-card)',
              borderColor: 'var(--border-strong)',
              color: 'var(--text-primary)',
            }}
          >
            <span>{t.removedNotice(getAssetDisplayName(undoRemove.asset, lang))}</span>
            <button
              onClick={handleUndoRemove}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-sky-500 hover:bg-sky-600 text-white font-semibold cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              {t.undoBtn}
            </button>
            <button
              onClick={() => setUndoRemove(null)}
              className="p-0.5 hover:bg-slate-500/20 rounded cursor-pointer opacity-70"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {activeToast && (
          <div className="max-w-sm rounded-lg border border-amber-500/50 bg-slate-900/95 text-amber-200 shadow-2xl px-3.5 py-2.5 flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <div className="text-xs leading-snug flex-1">{activeToast.message}</div>
            <button onClick={dismissToast} className="p-0.5 hover:bg-white/10 rounded cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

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
                  gridTemplateColumns: `repeat(${colsFor(grouped.commodities.length, 4)}, minmax(0, 1fr))`,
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
                  gridTemplateColumns: `repeat(${colsFor(grouped.fx.length, 4)}, minmax(0, 1fr))`,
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
              gridTemplateColumns: `repeat(${colsFor(grouped.indices.length, 6)}, minmax(0, 1fr))`,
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
            <div className="flex items-center justify-between gap-2 mb-1 shrink-0 px-0.5">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="text-[10px] xl:text-[11px] font-bold tracking-wider uppercase opacity-75 truncate">
                  {t.secSemis}
                </span>
                {lang === 'zh' && (
                  <span className="hidden 2xl:inline text-[10px] font-mono-num opacity-45 truncate">
                    SEMIS · COMPUTE · MEMORY
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {/* Always-visible live spot pills (H100 + DXI on 14", + Token on xl+) */}
                {h100Pill?.value != null && (
                  <button
                    onClick={() => setAiSpotDetailId('ai_h100')}
                    title={`${lang === 'zh' ? h100Pill.nameZh : h100Pill.nameEn} (${h100Pill.source})`}
                    className="hidden sm:inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono-num text-[10px] bg-sky-500/12 text-sky-400 hover:bg-sky-500/20 cursor-pointer transition-colors"
                  >
                    <span className="opacity-75">H100</span>
                    <span className="font-semibold">{formatPrice(h100Pill.value, 2, '$')}/h</span>
                  </button>
                )}
                {dxiPill?.value != null && (
                  <button
                    onClick={() => setAiSpotDetailId('ai_dxi')}
                    title={`${lang === 'zh' ? dxiPill.nameZh : dxiPill.nameEn} (${dxiPill.sourceDate ?? ''})`}
                    className="hidden md:inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono-num text-[10px] bg-amber-500/12 text-amber-400 hover:bg-amber-500/20 cursor-pointer transition-colors"
                  >
                    <span className="opacity-75">DXI</span>
                    <span
                      className="font-semibold"
                      style={{
                        color:
                          getDirection(dxiPill.changePct) === 'up'
                            ? 'var(--color-up)'
                            : getDirection(dxiPill.changePct) === 'down'
                            ? 'var(--color-down)'
                            : undefined,
                      }}
                    >
                      {dxiPill.changePct !== null ? formatPct(dxiPill.changePct) : formatPrice(dxiPill.value, 0)}
                    </span>
                  </button>
                )}
                {tokenPill?.value != null && (
                  <button
                    onClick={() => setAiSpotDetailId('ai_token_flagship')}
                    title={`${lang === 'zh' ? tokenPill.nameZh : tokenPill.nameEn} (${tokenPill.source})`}
                    className="hidden xl:inline-flex items-center gap-1 px-1.5 py-0.5 rounded font-mono-num text-[10px] bg-violet-500/12 text-violet-400 hover:bg-violet-500/20 cursor-pointer transition-colors"
                  >
                    <span className="opacity-75">Token</span>
                    <span className="font-semibold">{formatPrice(tokenPill.value, 2, '$')}/M</span>
                  </button>
                )}

                {/* Equities vs Spot Chain Segmented Toggle */}
                <div
                  className="inline-flex rounded p-0.5 border text-[10px]"
                  style={{
                    backgroundColor: 'var(--bg-app)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <button
                    onClick={() => setSemisView('equities')}
                    title={t.semisViewEquitiesTip}
                    className={`px-1.5 py-0.5 rounded flex items-center gap-0.5 cursor-pointer transition-colors ${
                      semisView === 'equities'
                        ? 'bg-sky-500 text-white font-semibold'
                        : 'opacity-65 hover:opacity-100'
                    }`}
                  >
                    <Layers className="w-2.5 h-2.5" />
                    <span>{t.semisViewEquities}</span>
                  </button>
                  <button
                    onClick={() => setSemisView('spot')}
                    title={t.semisViewSpotTip}
                    className={`px-1.5 py-0.5 rounded flex items-center gap-1 cursor-pointer transition-colors ${
                      semisView === 'spot'
                        ? 'bg-sky-500 text-white font-semibold'
                        : 'opacity-65 hover:opacity-100'
                    }`}
                  >
                    <Cpu className="w-2.5 h-2.5" />
                    <span>{t.semisViewSpot}</span>
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        aiFeedsAllLive
                          ? semisView === 'spot'
                            ? 'bg-emerald-200'
                            : 'bg-emerald-400'
                          : aiFeedsAnyLive
                          ? 'bg-amber-400'
                          : 'bg-slate-400/60'
                      }`}
                    />
                  </button>
                </div>

                <button
                  onClick={() => setAddOpen(true)}
                  title={t.addSymbol}
                  className="opacity-45 hover:opacity-100 p-0.5 rounded hover:bg-slate-500/20 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            </div>

            {semisView === 'equities' ? (
              <div
                className="flex-1 min-h-0 grid gap-1.5 xl:gap-2"
                style={{
                  gridTemplateColumns: `repeat(${colsFor(grouped.semis.length, 5)}, minmax(0, 1fr))`,
                }}
              >
                {grouped.semis.map((a) => renderCard(a, false))}
              </div>
            ) : (
              <AiSpotGrid
                lang={lang}
                aiChain={snapshot?.aiChain}
                alertedIds={alertedAssetIds}
                onSelectMetric={handleSelectAiMetric}
                onQuickAlert={handleAiQuickAlert}
              />
            )}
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

      {/* Lazy-Loaded Interactive Modals & Drawers */}
      <Suspense fallback={null}>
        {chartTarget && (
          <ChartModal
            lang={lang}
            target={chartTarget}
            liveQuote={liveChartQuote}
            theme={theme}
            colorScheme={colorScheme}
            onClose={() => setChartTarget(null)}
            onQuickAlert={(target) => {
              setChartTarget(null);
              setAlertTargetAssetId(target.id);
              setAlertsOpen(true);
            }}
          />
        )}

        {aiSpotDetailId && (
          <AiSpotDetailModal
            lang={lang}
            metricId={aiSpotDetailId}
            liveMetric={aiMetricsById.get(aiSpotDetailId)}
            theme={theme}
            colorScheme={colorScheme}
            onClose={() => setAiSpotDetailId(null)}
            onQuickAlert={(id) => {
              setAiSpotDetailId(null);
              setAlertTargetAssetId(id);
              setAlertsOpen(true);
            }}
          />
        )}

        {addOpen && (
          <AddSymbolModal
            lang={lang}
            open={addOpen}
            existingIds={existingIds}
            existingCodes={existingCodes}
            onClose={() => setAddOpen(false)}
            onAdd={handleAddAsset}
          />
        )}

        {alertsOpen && (
          <AlertsDrawer
            lang={lang}
            open={alertsOpen}
            initialAssetId={alertTargetAssetId}
            watchlist={watchlist}
            quotes={snapshot?.quotes}
            aiChain={snapshot?.aiChain}
            rules={rules}
            events={events}
            onClose={() => setAlertsOpen(false)}
            onAddRule={addRule}
            onToggleRule={toggleRule}
            onRemoveRule={removeRule}
            onClearEvents={clearEvents}
          />
        )}

        {settingsOpen && (
          <SettingsModal
            lang={lang}
            open={settingsOpen}
            proxyInfo={snapshot?.proxyInfo}
            aiFeeds={snapshot?.aiChain?.feeds}
            onClose={() => setSettingsOpen(false)}
            onResetWatchlist={() => setWatchlist(DEFAULT_ASSETS)}
          />
        )}
      </Suspense>
    </div>
  );
}

export default App;

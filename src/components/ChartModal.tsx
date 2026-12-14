import React, { useEffect, useRef, useState } from 'react';
import { Bell, Loader2, X } from 'lucide-react';
import type { ColorScheme, KlineResponse, Lang, ProviderType, QuoteData, ThemeMode } from '../types';
import { echarts, type EChartsInstance } from '../utils/echarts';
import { formatDelta, formatPct, formatPrice, getDirection } from '../utils/format';
import { TEXT, translateSource } from '../utils/i18n';

export interface ChartTarget {
  id: string;
  name: string;
  shortCode: string;
  provider: ProviderType;
  providerCode: string;
  decimals: number;
  currency?: string;
  isYield?: boolean;
  quote?: QuoteData;
}

interface ChartModalProps {
  lang: Lang;
  target: ChartTarget | null;
  liveQuote?: QuoteData;
  theme: ThemeMode;
  colorScheme: ColorScheme;
  onClose: () => void;
  onQuickAlert?: (target: ChartTarget) => void;
}

const INTERVAL_KEYS: Array<'1m' | '5m' | '1d' | '1w'> = ['1m', '5m', '1d', '1w'];

export const ChartModal: React.FC<ChartModalProps> = ({
  lang,
  target,
  liveQuote,
  theme,
  colorScheme,
  onClose,
  onQuickAlert,
}) => {
  const t = TEXT[lang];
  const [interval, setInterval] = useState<'1m' | '5m' | '1d' | '1w'>('1m');
  const [data, setData] = useState<KlineResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chartElRef = useRef<HTMLDivElement | null>(null);
  const chartInstRef = useRef<EChartsInstance | null>(null);

  useEffect(() => {
    if (!target) return;
    setInterval('1m');
  }, [target?.id]);

  // Keyboard shortcuts 1/2/3/4 to switch 1m/5m/1d/1w intervals
  useEffect(() => {
    if (!target) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const idx = Number(e.key) - 1;
      if (idx >= 0 && idx < INTERVAL_KEYS.length) {
        setInterval(INTERVAL_KEYS[idx]);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [target]);

  useEffect(() => {
    if (!target) return;
    let cancelled = false;

    const loadKline = (silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      const params = new URLSearchParams({
        id: target.id,
        interval,
        provider: target.provider,
        code: target.providerCode,
        name: target.name,
      });

      fetch(`/api/kline?${params.toString()}`)
        .then((r) => {
          if (!r.ok) throw new Error(`HTTP ${r.status}`);
          return r.json();
        })
        .then((res: KlineResponse) => {
          if (!cancelled) setData(res);
        })
        .catch((e) => {
          if (!cancelled && !silent) setError(String(e));
        })
        .finally(() => {
          if (!cancelled && !silent) setLoading(false);
        });
    };

    loadKline(false);

    // Silently refresh intraday bars every 30s while modal stays open on 1m/5m
    const refreshTimer =
      interval === '1m' || interval === '5m'
        ? window.setInterval(() => loadKline(true), 30_000)
        : null;

    return () => {
      cancelled = true;
      if (refreshTimer !== null) window.clearInterval(refreshTimer);
    };
  }, [target, interval]);

  useEffect(() => {
    if (!target || !chartElRef.current) return;
    const chart = echarts.init(chartElRef.current, undefined, { renderer: 'canvas' });
    chartInstRef.current = chart;
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(chartElRef.current);
    return () => {
      ro.disconnect();
      chart.dispose();
      chartInstRef.current = null;
    };
  }, [target]);

  useEffect(() => {
    const chart = chartInstRef.current;
    if (!chart || !data || !target) return;

    const rawBars = data.bars;
    if (rawBars.length === 0) {
      chart.clear();
      return;
    }

    // Patch latest bar with live SSE quote price so chart tail moves in real time
    const livePrice = liveQuote?.price;
    const bars =
      livePrice !== null && livePrice !== undefined && Number.isFinite(livePrice)
        ? [
            ...rawBars.slice(0, -1),
            {
              ...rawBars[rawBars.length - 1],
              close: livePrice,
              high: Math.max(rawBars[rawBars.length - 1].high, livePrice),
              low: Math.min(rawBars[rawBars.length - 1].low, livePrice),
            },
          ]
        : rawBars;

    const isDark = theme === 'dark';
    const upColor = colorScheme === 'cn' ? '#f43f5e' : '#10b981';
    const downColor = colorScheme === 'cn' ? '#10b981' : '#f43f5e';
    const times = bars.map((b) => (interval === '1m' ? b.time.slice(-5) : b.time));

    if (interval === '1m') {
      const closes = bars.map((b) => b.close);
      const last = closes[closes.length - 1];
      const ref = data.prevClose ?? closes[0];
      const lineColor = last >= ref ? upColor : downColor;

      chart.setOption(
        {
          animationDuration: 250,
          grid: { top: 20, right: 20, bottom: 32, left: 60 },
          tooltip: {
            trigger: 'axis',
            backgroundColor: isDark ? '#0f172a' : '#ffffff',
            borderColor: isDark ? 'rgba(148,163,184,0.25)' : 'rgba(15,23,42,0.15)',
            textStyle: { color: isDark ? '#f1f5f9' : '#0f172a', fontSize: 12, fontFamily: 'JetBrains Mono, monospace' },
          },
          xAxis: {
            type: 'category',
            data: times,
            boundaryGap: false,
            axisLine: { lineStyle: { color: isDark ? 'rgba(148,163,184,0.2)' : 'rgba(15,23,42,0.15)' } },
            axisLabel: { color: isDark ? '#94a3b8' : '#475569', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' },
          },
          yAxis: {
            type: 'value',
            scale: true,
            splitLine: { lineStyle: { color: isDark ? 'rgba(148,163,184,0.09)' : 'rgba(15,23,42,0.07)', type: 'dashed' } },
            axisLabel: {
              color: isDark ? '#94a3b8' : '#475569',
              fontSize: 11,
              fontFamily: 'JetBrains Mono, monospace',
              formatter: (v: number) => (target.isYield ? `${v.toFixed(2)}%` : v.toFixed(target.decimals)),
            },
          },
          series: [
            {
              name: target.name,
              type: 'line',
              data: closes,
              showSymbol: false,
              lineStyle: { color: lineColor, width: 2 },
              areaStyle: {
                color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                  { offset: 0, color: `${lineColor}44` },
                  { offset: 1, color: `${lineColor}03` },
                ]),
              },
              markLine: data.prevClose
                ? {
                    silent: true,
                    symbol: 'none',
                    label: {
                      formatter: `${t.prevClose} ${target.isYield ? data.prevClose.toFixed(3) + '%' : data.prevClose.toFixed(target.decimals)}`,
                      color: '#94a3b8',
                      fontSize: 10,
                    },
                    lineStyle: { color: '#64748b', type: 'dashed', width: 1 },
                    data: [{ yAxis: data.prevClose }],
                  }
                : undefined,
            },
          ],
        },
        true
      );
    } else {
      // Candlestick + MA5 + MA20
      const ohlc = bars.map((b) => [b.open, b.close, b.low, b.high]);
      const ma = (n: number) =>
        bars.map((_, idx) => {
          if (idx < n - 1) return null;
          let sum = 0;
          for (let j = 0; j < n; j++) sum += bars[idx - j].close;
          return Number((sum / n).toFixed(target.decimals + 1));
        });

      chart.setOption(
        {
          animationDuration: 250,
          grid: { top: 24, right: 20, bottom: 52, left: 60 },
          tooltip: {
            trigger: 'axis',
            axisPointer: { type: 'cross' },
            backgroundColor: isDark ? '#0f172a' : '#ffffff',
            borderColor: isDark ? 'rgba(148,163,184,0.25)' : 'rgba(15,23,42,0.15)',
            textStyle: { color: isDark ? '#f1f5f9' : '#0f172a', fontSize: 12, fontFamily: 'JetBrains Mono, monospace' },
          },
          xAxis: {
            type: 'category',
            data: times,
            axisLine: { lineStyle: { color: isDark ? 'rgba(148,163,184,0.2)' : 'rgba(15,23,42,0.15)' } },
            axisLabel: { color: isDark ? '#94a3b8' : '#475569', fontSize: 11, fontFamily: 'JetBrains Mono, monospace' },
          },
          yAxis: {
            type: 'value',
            scale: true,
            splitLine: { lineStyle: { color: isDark ? 'rgba(148,163,184,0.09)' : 'rgba(15,23,42,0.07)', type: 'dashed' } },
            axisLabel: {
              color: isDark ? '#94a3b8' : '#475569',
              fontSize: 11,
              fontFamily: 'JetBrains Mono, monospace',
              formatter: (v: number) => (target.isYield ? `${v.toFixed(2)}%` : v.toFixed(target.decimals)),
            },
          },
          dataZoom: [
            { type: 'inside', start: Math.max(0, 100 - Math.round((80 / Math.max(bars.length, 1)) * 100)), end: 100 },
            {
              type: 'slider',
              height: 18,
              bottom: 8,
              borderColor: 'transparent',
              backgroundColor: isDark ? 'rgba(148,163,184,0.08)' : 'rgba(15,23,42,0.06)',
            },
          ],
          series: [
            {
              name: t.klineSeries,
              type: 'candlestick',
              data: ohlc,
              itemStyle: {
                color: upColor,
                color0: downColor,
                borderColor: upColor,
                borderColor0: downColor,
              },
            },
            {
              name: 'MA5',
              type: 'line',
              data: ma(5),
              smooth: true,
              showSymbol: false,
              lineStyle: { width: 1.2, color: '#f59e0b' },
            },
            {
              name: 'MA20',
              type: 'line',
              data: ma(20),
              smooth: true,
              showSymbol: false,
              lineStyle: { width: 1.2, color: '#38bdf8' },
            },
          ],
        },
        true
      );
    }
  }, [data, liveQuote?.price, interval, theme, colorScheme, target]);

  if (!target) return null;

  const q = liveQuote ?? target.quote;
  const dir = getDirection(q?.changePct);
  const priceColor =
    dir === 'up' ? 'var(--color-up)' : dir === 'down' ? 'var(--color-down)' : 'var(--text-primary)';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl h-[76vh] min-h-[460px] rounded-xl border shadow-2xl flex flex-col overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Bar */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-baseline gap-3 min-w-0">
            <h2 className="text-base font-bold truncate">{target.name}</h2>
            <span className="text-xs font-mono-num opacity-60">{target.shortCode}</span>
            {q && q.price !== null && (
              <>
                <span className="text-xl font-bold font-mono-num" style={{ color: priceColor }}>
                  {target.isYield ? `${q.price.toFixed(3)}%` : formatPrice(q.price, target.decimals, target.currency)}
                </span>
                <span className="text-xs font-mono-num font-semibold" style={{ color: priceColor }}>
                  {formatDelta(q.change, target.decimals)} ({formatPct(q.changePct)})
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onQuickAlert && !target.isYield && (
              <button
                onClick={() => onQuickAlert(target)}
                className="h-7 px-2.5 rounded-md text-xs font-medium flex items-center gap-1.5 border cursor-pointer hover:border-amber-400/60"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <Bell className="w-3.5 h-3.5 text-amber-400" />
                {t.setAlert}
              </button>
            )}
            <button
              onClick={onClose}
              className="h-7 w-7 rounded-md flex items-center justify-center hover:bg-slate-500/20 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Interval & Summary Bar */}
        <div
          className="px-4 py-2 border-b flex items-center justify-between gap-3 shrink-0 text-xs"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-1">
            {INTERVAL_KEYS.map((key, idx) => (
              <button
                key={key}
                onClick={() => setInterval(key)}
                title={`${t.intervals[key]} (${idx + 1})`}
                className={`px-2.5 py-1 rounded-md font-medium cursor-pointer transition-colors ${
                  interval === key ? 'bg-sky-500 text-white' : 'hover:bg-slate-500/15'
                }`}
              >
                {t.intervals[key]}
              </button>
            ))}
          </div>

          <div className="hidden sm:flex items-center gap-4 font-mono-num text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            {q?.high != null && <span>{t.high}: {formatPrice(q.high, target.decimals)}</span>}
            {q?.low != null && <span>{t.low}: {formatPrice(q.low, target.decimals)}</span>}
            {q?.prevClose != null && <span>{t.prevClose}: {formatPrice(q.prevClose, target.decimals)}</span>}
            <span>{t.source}: {translateSource(data?.source ?? q?.source, lang)}</span>
          </div>
        </div>

        {/* Chart Area */}
        <div className="flex-1 min-h-0 relative p-2">
          {loading && (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-black/20">
              <Loader2 className="w-6 h-6 animate-spin text-sky-400" />
            </div>
          )}
          {error && !loading && (
            <div className="absolute inset-0 flex items-center justify-center text-xs text-rose-400">
              {t.klineError}{error}
            </div>
          )}
          {!loading && !error && data && data.bars.length === 0 && (
            <div className="absolute inset-0 flex items-center justify-center text-xs opacity-60">
              {t.klineEmpty}
            </div>
          )}
          <div ref={chartElRef} className="w-full h-full" />
        </div>
      </div>
    </div>
  );
};

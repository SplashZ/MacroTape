import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Bell, ExternalLink, Loader2, X } from 'lucide-react';
import type {
  AiChainDetailResponse,
  AiChainMetricId,
  AiChainMetricSummary,
  ColorScheme,
  Lang,
  ThemeMode,
} from '../types';
import { echarts, type EChartsInstance } from '../utils/echarts';
import { formatPct, formatPrice, getDirection } from '../utils/format';
import { TEXT } from '../utils/i18n';

interface AiSpotDetailModalProps {
  lang: Lang;
  metricId: AiChainMetricId | null;
  liveMetric?: AiChainMetricSummary;
  theme: ThemeMode;
  colorScheme: ColorScheme;
  onClose: () => void;
  onQuickAlert: (id: AiChainMetricId) => void;
}

function parseSortableValue(val: string | number | null | undefined): number | string {
  if (val === null || val === undefined) return Number.NEGATIVE_INFINITY;
  if (typeof val === 'number') return val;
  const s = String(val).trim();
  if (!s || s === '--') return Number.NEGATIVE_INFINITY;
  const numMatch = s.match(/^[+-]?\$?([\d,]+(?:\.\d+)?)/);
  if (numMatch) {
    const sign = s.startsWith('-') ? -1 : 1;
    const n = Number(numMatch[1].replace(/,/g, ''));
    if (Number.isFinite(n)) return sign * n;
  }
  return s.toLowerCase();
}

export const AiSpotDetailModal: React.FC<AiSpotDetailModalProps> = ({
  lang,
  metricId,
  liveMetric,
  theme,
  colorScheme,
  onClose,
  onQuickAlert,
}) => {
  const t = TEXT[lang];
  const [detail, setDetail] = useState<AiChainDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const chartElRef = useRef<HTMLDivElement | null>(null);
  const chartInstRef = useRef<EChartsInstance | null>(null);

  useEffect(() => {
    setSortKey(null);
    setSortDir('asc');
  }, [metricId]);

  const liveUpdatedAt = liveMetric?.updatedAt ?? 0;

  useEffect(() => {
    if (!metricId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    const isSilentRefresh = detail?.metric.id === metricId;
    if (!isSilentRefresh) {
      setLoading(true);
      setError(null);
    }
    fetch(`/api/ai-chain/detail?id=${encodeURIComponent(metricId)}`)
      .then((r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.json();
      })
      .then((data: AiChainDetailResponse) => {
        if (!cancelled) setDetail(data);
      })
      .catch((err) => {
        if (!cancelled && !isSilentRefresh) setError(String(err));
      })
      .finally(() => {
        if (!cancelled && !isSilentRefresh) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [metricId, liveUpdatedAt]);

  useEffect(() => {
    if (!metricId || !chartElRef.current) return;
    const chart = echarts.init(chartElRef.current, undefined, { renderer: 'canvas' });
    chartInstRef.current = chart;
    const ro = new ResizeObserver(() => chart.resize());
    ro.observe(chartElRef.current);
    return () => {
      ro.disconnect();
      chart.dispose();
      chartInstRef.current = null;
    };
  }, [metricId, detail?.history.length]);

  useEffect(() => {
    const chart = chartInstRef.current;
    if (!chart || !detail) return;
    const hist = detail.history;
    if (hist.length < 2) {
      chart.clear();
      return;
    }

    const isDark = theme === 'dark';
    const upColor = colorScheme === 'cn' ? '#f43f5e' : '#10b981';
    const downColor = colorScheme === 'cn' ? '#10b981' : '#f43f5e';
    const first = hist[0].value;
    const last = hist[hist.length - 1].value;
    const lineColor = last > first ? upColor : last < first ? downColor : '#38bdf8';
    const m = detail.metric;

    chart.setOption(
      {
        animationDuration: 220,
        grid: { top: 18, right: 18, bottom: 26, left: 56 },
        tooltip: {
          trigger: 'axis',
          backgroundColor: isDark ? '#0f172a' : '#ffffff',
          borderColor: isDark ? 'rgba(148,163,184,0.25)' : 'rgba(15,23,42,0.15)',
          textStyle: {
            color: isDark ? '#f1f5f9' : '#0f172a',
            fontSize: 11,
            fontFamily: 'JetBrains Mono, monospace',
          },
          valueFormatter: (v: unknown) =>
            typeof v === 'number'
              ? `${formatPrice(v, m.decimals, m.currency)}${m.unit ?? ''}`
              : String(v),
        },
        xAxis: {
          type: 'category',
          data: hist.map((p) => p.date),
          boundaryGap: false,
          axisLine: {
            lineStyle: { color: isDark ? 'rgba(148,163,184,0.2)' : 'rgba(15,23,42,0.15)' },
          },
          axisLabel: {
            color: isDark ? '#94a3b8' : '#475569',
            fontSize: 10,
            fontFamily: 'JetBrains Mono, monospace',
          },
        },
        yAxis: {
          type: 'value',
          scale: true,
          splitLine: {
            lineStyle: {
              color: isDark ? 'rgba(148,163,184,0.09)' : 'rgba(15,23,42,0.07)',
              type: 'dashed',
            },
          },
          axisLabel: {
            color: isDark ? '#94a3b8' : '#475569',
            fontSize: 10,
            fontFamily: 'JetBrains Mono, monospace',
            formatter: (v: number) => `${m.currency ?? ''}${v.toFixed(m.decimals)}`,
          },
        },
        series: [
          {
            name: lang === 'zh' ? m.nameZh : m.nameEn,
            type: 'line',
            data: hist.map((p) => p.value),
            smooth: 0.2,
            symbol: hist.length <= 25 ? 'circle' : 'none',
            symbolSize: 5,
            lineStyle: { color: lineColor, width: 2 },
            itemStyle: { color: lineColor },
            areaStyle: {
              color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
                { offset: 0, color: `${lineColor}40` },
                { offset: 1, color: `${lineColor}03` },
              ]),
            },
          },
        ],
      },
      true
    );
  }, [detail, theme, colorScheme, lang]);

  const sortedRows = useMemo(() => {
    const rows = detail?.rows ?? [];
    if (!sortKey) return rows;
    return [...rows].sort((a, b) => {
      const av = parseSortableValue(a.cells[sortKey]);
      const bv = parseSortableValue(b.cells[sortKey]);
      let cmp = 0;
      if (typeof av === 'number' && typeof bv === 'number') {
        cmp = av - bv;
      } else {
        cmp = String(av).localeCompare(String(bv));
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [detail?.rows, sortKey, sortDir]);

  if (!metricId) return null;

  const m = liveMetric ?? detail?.metric;

  const handleSort = (key: string) => {
    if (sortKey === key) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };
  const dir = getDirection(m?.changePct);
  const priceColor =
    dir === 'up'
      ? 'var(--color-up)'
      : dir === 'down'
      ? 'var(--color-down)'
      : 'var(--text-primary)';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl h-[80vh] min-h-[480px] rounded-xl border shadow-2xl flex flex-col overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-baseline gap-2.5 min-w-0 flex-wrap">
            <h2 className="text-base font-bold truncate">
              {m ? (lang === 'zh' ? m.nameZh : m.nameEn) : t.loading}
            </h2>
            {m && (
              <>
                <span className="text-xs font-mono-num opacity-60">{m.shortCode}</span>
                {m.value !== null && (
                  <span className="text-xl font-bold font-mono-num" style={{ color: priceColor }}>
                    {formatPrice(m.value, m.decimals, m.currency)}
                    {m.unit ?? ''}
                  </span>
                )}
                {m.changePct !== null && (
                  <span className="text-xs font-mono-num font-semibold" style={{ color: priceColor }}>
                    {formatPct(m.changePct)}
                  </span>
                )}
                {m.sourceDate && (
                  <span className="text-[11px] font-mono-num opacity-60">
                    ({m.sourceDate})
                  </span>
                )}
              </>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {detail?.sourceUrl && (
              <a
                href={detail.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="h-7 px-2 rounded-md text-[11px] font-medium flex items-center gap-1 border hover:border-sky-500/60"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <span>{m?.source}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            <button
              onClick={() => onQuickAlert(metricId)}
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
            <button
              onClick={onClose}
              className="h-7 w-7 rounded-md flex items-center justify-center hover:bg-slate-500/20 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        {loading ? (
          <div className="flex-1 flex items-center justify-center">
            <Loader2 className="w-6 h-6 animate-spin text-sky-400" />
          </div>
        ) : error ? (
          <div className="flex-1 flex items-center justify-center text-xs text-rose-400 px-4">
            {error}
          </div>
        ) : detail ? (
          <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
            {/* Upper: Historical Trend Chart */}
            <div
              className="h-[38%] min-h-[155px] border-b relative px-2 py-1.5 shrink-0"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {detail.history.length >= 2 ? (
                <div ref={chartElRef} className="w-full h-full" />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-center px-6">
                  <div className="text-xs font-medium opacity-80">{t.aiSpotColdStartTitle}</div>
                  <div className="text-[11px] opacity-55 max-w-lg">{t.aiSpotColdStartDesc}</div>
                  {m?.rangeBar && (
                    <div className="w-full max-w-md flex items-center gap-2.5 mt-1 text-xs font-mono-num">
                      <span>{m.rangeBar.lowLabel}</span>
                      <div
                        className="flex-1 h-2 rounded-full relative overflow-hidden"
                        style={{ backgroundColor: 'var(--bg-elevated)' }}
                      >
                        <div
                          className="absolute top-0 bottom-0 left-0 rounded-full bg-sky-400/75"
                          style={{ width: `${Math.max(8, Math.min(95, m.rangeBar.pct))}%` }}
                        />
                      </div>
                      <span>{m.rangeBar.highLabel}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Lower: Constituent Breakdown Table */}
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div
                className="px-4 py-2 border-b flex items-center justify-between gap-2 shrink-0"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <span className="text-xs font-semibold">
                  {lang === 'zh' ? detail.constituentsTitleZh : detail.constituentsTitleEn}
                </span>
                <span className="text-[10px] font-mono-num opacity-60">
                  {detail.rows.length} {t.aiSpotRowsUnit}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto">
                {detail.rows.length === 0 ? (
                  <div className="py-8 text-center text-xs opacity-55">{t.aiSpotNoRows}</div>
                ) : (
                  <table className="w-full text-xs border-collapse">
                    <thead
                      className="sticky top-0 z-10 text-[10.5px] uppercase tracking-wider"
                      style={{
                        backgroundColor: 'var(--bg-card)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      <tr className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                        {detail.columns.map((col) => {
                          const active = sortKey === col.key;
                          return (
                            <th
                              key={col.key}
                              onClick={() => handleSort(col.key)}
                              className={`px-4 py-2 font-semibold cursor-pointer select-none hover:text-sky-400 transition-colors ${
                                col.align === 'right' ? 'text-right' : 'text-left'
                              }`}
                            >
                              <span className="inline-flex items-center gap-1">
                                {lang === 'zh' ? col.labelZh : col.labelEn}
                                {active &&
                                  (sortDir === 'asc' ? (
                                    <ArrowUp className="w-3 h-3 text-sky-400" />
                                  ) : (
                                    <ArrowDown className="w-3 h-3 text-sky-400" />
                                  ))}
                              </span>
                            </th>
                          );
                        })}
                      </tr>
                    </thead>
                    <tbody>
                      {sortedRows.map((row) => (
                        <tr
                          key={row.id}
                          className="border-b transition-colors hover:bg-sky-500/8"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            backgroundColor: row.highlight ? 'rgba(56,189,248,0.06)' : undefined,
                          }}
                        >
                          {detail.columns.map((col) => {
                            const val = row.cells[col.key];
                            const strVal = val === null || val === undefined ? '--' : String(val);
                            const isSignedPct =
                              (col.key === 'change' || col.key === 'vsMedian') &&
                              /^[+-]\d/.test(strVal);
                            const cellColor = isSignedPct
                              ? strVal.startsWith('+')
                                ? 'var(--color-up)'
                                : strVal.startsWith('-')
                                ? 'var(--color-down)'
                                : undefined
                              : undefined;
                            return (
                              <td
                                key={col.key}
                                className={`px-4 py-1.5 ${
                                  col.align === 'right' ? 'text-right font-mono-num' : 'text-left'
                                } ${col.key === 'avg' || col.key === 'blended' || col.key === 'price' ? 'font-semibold' : ''}`}
                                style={{ color: cellColor }}
                              >
                                {strVal}
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>

              {/* Methodology Footnote */}
              <div
                className="px-4 py-2 border-t text-[11px] opacity-65 shrink-0 leading-snug"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {lang === 'zh' ? detail.methodologyZh : detail.methodologyEn}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
};

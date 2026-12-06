import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Grid2x2, TrendingUp } from 'lucide-react';
import type { ColorScheme, Lang, ThemeMode, TreasuryCurveData, TreasuryTenorPoint } from '../types';
import type { EChartsInstance } from '../utils/echarts';
import { formatBp, getDirection } from '../utils/format';
import { TEXT, translateSource } from '../utils/i18n';

interface TreasuryCurveCardProps {
  lang: Lang;
  treasury?: TreasuryCurveData;
  theme: ThemeMode;
  colorScheme: ColorScheme;
  onSelectTenor: (tenor: TreasuryTenorPoint) => void;
}

type TreasuryViewMode = 'split' | 'curve';
type TenorScope = 'core6' | 'all9';

const TenorSparkline: React.FC<{
  data: number[];
  prevYield: number | null;
  direction: 'up' | 'down' | 'flat';
  tenor: string;
}> = React.memo(({ data, prevYield, direction, tenor }) => {
  const { pathD, areaD, lastX, lastY, refY } = useMemo(() => {
    if (!data || data.length < 2) {
      return { pathD: '', areaD: '', lastX: 0, lastY: 0, refY: null };
    }
    const w = 140;
    const h = 30;
    const padY = 2.5;
    const all = prevYield !== null ? [...data, prevYield] : data;
    const min = Math.min(...all);
    const max = Math.max(...all);
    const span = max - min || 0.01;
    const toY = (v: number) => h - padY - ((v - min) / span) * (h - padY * 2);
    const pts = data.map((v, i) => ({
      x: (i / (data.length - 1)) * w,
      y: toY(v),
    }));
    const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    const area = `${line} L${w},${h} L0,${h} Z`;
    const last = pts[pts.length - 1];
    return {
      pathD: line,
      areaD: area,
      lastX: last.x,
      lastY: last.y,
      refY: prevYield !== null ? toY(prevYield) : null,
    };
  }, [data, prevYield]);

  if (!pathD) {
    return (
      <div className="w-full h-full flex items-center">
        <div className="w-full h-[1px] opacity-20" style={{ backgroundColor: 'var(--text-muted)' }} />
      </div>
    );
  }

  const strokeColor =
    direction === 'up'
      ? 'var(--color-up)'
      : direction === 'down'
      ? 'var(--color-down)'
      : 'var(--accent-curve)';
  const gradId = `ty_${tenor}`;

  return (
    <svg viewBox="0 0 140 30" preserveAspectRatio="none" className="w-full h-full overflow-visible">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.28" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      {refY !== null && (
        <line
          x1="0"
          y1={refY}
          x2="140"
          y2={refY}
          stroke="currentColor"
          strokeOpacity="0.16"
          strokeDasharray="2 2"
          strokeWidth="0.8"
        />
      )}
      <path d={areaD} fill={`url(#${gradId})`} />
      <path d={pathD} fill="none" stroke={strokeColor} strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle cx={lastX} cy={lastY} r="2" fill={strokeColor} />
    </svg>
  );
});

export const TreasuryCurveCard: React.FC<TreasuryCurveCardProps> = React.memo(({
  lang,
  treasury,
  theme,
  colorScheme,
  onSelectTenor,
}) => {
  const tr = TEXT[lang];
  const [viewMode, setViewMode] = useState<TreasuryViewMode>(() => {
    return (localStorage.getItem('mt_treasury_view') as TreasuryViewMode) || 'split';
  });
  const [scope, setScope] = useState<TenorScope>(() => {
    return (localStorage.getItem('mt_treasury_scope') as TenorScope) || 'core6';
  });

  const chartElRef = useRef<HTMLDivElement | null>(null);
  const chartInstRef = useRef<EChartsInstance | null>(null);
  const echartsModRef = useRef<typeof import('../utils/echarts').echarts | null>(null);
  const [chartReady, setChartReady] = useState(0);

  useEffect(() => {
    localStorage.setItem('mt_treasury_view', viewMode);
  }, [viewMode]);

  useEffect(() => {
    localStorage.setItem('mt_treasury_scope', scope);
  }, [scope]);

  const tenors = treasury?.tenors ?? [];
  const coreTenors = tenors.filter((t) => t.core);
  const visibleSplitTenors = scope === 'all9' ? tenors : coreTenors;

  const spread10y2y = treasury?.spread10y2yBp ?? null;
  const spread10y6m = treasury?.spread10y6mBp ?? null;
  const isInverted = spread10y2y !== null && spread10y2y < 0;

  // Dynamically load tree-shaken ECharts only when user switches to 'curve' mode
  useEffect(() => {
    if (viewMode !== 'curve') {
      chartInstRef.current?.dispose();
      chartInstRef.current = null;
      return;
    }
    let cancelled = false;
    let ro: ResizeObserver | null = null;

    import('../utils/echarts').then(({ echarts }) => {
      if (cancelled) return;
      const el = chartElRef.current;
      if (!el) return;
      echartsModRef.current = echarts;
      const chart = echarts.init(el, undefined, { renderer: 'canvas' });
      chartInstRef.current = chart;
      ro = new ResizeObserver(() => chart.resize());
      ro.observe(el);
      setChartReady((n) => n + 1);
    });

    return () => {
      cancelled = true;
      ro?.disconnect();
      chartInstRef.current?.dispose();
      chartInstRef.current = null;
    };
  }, [viewMode]);

  useEffect(() => {
    if (viewMode !== 'curve') return;
    const chart = chartInstRef.current;
    const echarts = echartsModRef.current;
    if (!chart || !echarts || tenors.length === 0) return;

    const isDark = theme === 'dark';
    const xLabels = tenors.map((t) => t.tenor);
    const currVals = tenors.map((t) => (t.yield !== null ? Number(t.yield.toFixed(3)) : null));
    const prevVals = tenors.map((t) => (t.prevYield !== null ? Number(t.prevYield.toFixed(3)) : null));

    const validNums = [...currVals, ...prevVals].filter((v): v is number => v !== null);
    const minVal = validNums.length ? Math.floor((Math.min(...validNums) - 0.15) * 10) / 10 : 3.5;
    const maxVal = validNums.length ? Math.ceil((Math.max(...validNums) + 0.15) * 10) / 10 : 5.5;

    const curveColor = isDark ? '#38bdf8' : '#0284c7';
    const prevColor = isDark ? '#64748b' : '#94a3b8';

    chart.setOption({
      animation: false,
      grid: { top: 14, right: 12, bottom: 20, left: 38 },
      tooltip: {
        trigger: 'axis',
        backgroundColor: isDark ? '#0f172a' : '#ffffff',
        borderColor: isDark ? 'rgba(148,163,184,0.25)' : 'rgba(15,23,42,0.15)',
        textStyle: {
          color: isDark ? '#f1f5f9' : '#0f172a',
          fontSize: 11,
          fontFamily: 'JetBrains Mono, monospace',
        },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : [params];
          const first = list[0] as { dataIndex?: number };
          const idx = first?.dataIndex ?? 0;
          const pt = tenors[idx];
          if (!pt) return '';
          return [
            `<div style="font-weight:700;margin-bottom:3px">${tr.treasuryPrefix} ${pt.tenor} (${translateSource(pt.source, lang)})</div>`,
            `<div>${tr.tooltipCurr}: <b>${pt.yield !== null ? pt.yield.toFixed(3) + '%' : '--'}</b></div>`,
            `<div>${tr.tooltipPrev}: ${pt.prevYield !== null ? pt.prevYield.toFixed(3) + '%' : '--'}</div>`,
            `<div>${tr.tooltipChange}: <b>${formatBp(pt.changeBp)}</b></div>`,
            `<div style="opacity:0.65;font-size:10px;margin-top:2px">${tr.tooltipClickHint}</div>`,
          ].join('');
        },
      },
      xAxis: {
        type: 'category',
        data: xLabels,
        boundaryGap: false,
        axisLine: { lineStyle: { color: isDark ? 'rgba(148,163,184,0.2)' : 'rgba(15,23,42,0.15)' } },
        axisTick: { show: false },
        axisLabel: {
          color: isDark ? '#94a3b8' : '#475569',
          fontSize: 10,
          fontFamily: 'JetBrains Mono, monospace',
          margin: 6,
        },
      },
      yAxis: {
        type: 'value',
        min: minVal,
        max: maxVal,
        splitNumber: 3,
        splitLine: {
          lineStyle: {
            color: isDark ? 'rgba(148,163,184,0.09)' : 'rgba(15,23,42,0.07)',
            type: 'dashed',
          },
        },
        axisLabel: {
          color: '#64748b',
          fontSize: 10,
          fontFamily: 'JetBrains Mono, monospace',
          formatter: (v: number) => `${v.toFixed(1)}%`,
        },
      },
      series: [
        {
          name: tr.tooltipPrev,
          type: 'line',
          data: prevVals,
          smooth: 0.3,
          symbol: 'none',
          lineStyle: { color: prevColor, width: 1.3, type: 'dashed' },
        },
        {
          name: tr.tooltipCurr,
          type: 'line',
          data: currVals,
          smooth: 0.3,
          symbol: 'circle',
          symbolSize: 5,
          itemStyle: {
            color: curveColor,
            borderColor: isDark ? '#0e1420' : '#ffffff',
            borderWidth: 1.5,
          },
          lineStyle: { color: curveColor, width: 2.2 },
          areaStyle: {
            color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
              { offset: 0, color: isDark ? 'rgba(56,189,248,0.24)' : 'rgba(2,132,199,0.18)' },
              { offset: 1, color: 'rgba(56,189,248,0.01)' },
            ]),
          },
        },
      ],
    });

    chart.off('click');
    chart.on('click', (params: { dataIndex?: number }) => {
      if (typeof params.dataIndex === 'number' && tenors[params.dataIndex]) {
        onSelectTenor(tenors[params.dataIndex]);
      }
    });
  }, [viewMode, tenors, theme, colorScheme, onSelectTenor, lang, tr, chartReady]);

  return (
    <div className="surface-card rounded-lg p-2 xl:p-2.5 flex flex-col h-full min-h-0">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-1.5 shrink-0 mb-1.5">
        <div className="flex items-center gap-1.5 min-w-0">
          <TrendingUp className="w-3.5 h-3.5 text-sky-400 shrink-0" />
          <span className="text-xs xl:text-[13px] font-semibold truncate">{tr.treasuryTitle}</span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* 10Y-2Y & 10Y-6M Spread Pills */}
          <span
            className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-mono-num text-[10px] font-semibold ${
              isInverted
                ? 'bg-amber-500/20 text-amber-400 border border-amber-500/40'
                : 'bg-sky-500/12 text-sky-400'
            }`}
            title={`10Y-2Y: ${formatBp(spread10y2y)} | 10Y-6M: ${formatBp(spread10y6m)}`}
          >
            {isInverted && <AlertTriangle className="w-2.5 h-2.5" />}
            10Y-2Y {formatBp(spread10y2y)}
            {isInverted && ` ${tr.inverted}`}
          </span>

          {/* 6 / 9 Tenor Toggle (in split mode) */}
          {viewMode === 'split' && (
            <button
              onClick={() => setScope((s) => (s === 'core6' ? 'all9' : 'core6'))}
              title={tr.tenorsToggleTip}
              className="px-1.5 py-0.5 rounded text-[10px] font-medium border cursor-pointer transition-colors hover:border-sky-500/50"
              style={{
                backgroundColor: 'var(--bg-elevated)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              {scope === 'core6' ? tr.tenors6 : tr.tenors9}
            </button>
          )}

          {/* Split vs Yield Curve Toggle */}
          <div
            className="inline-flex rounded p-0.5 border text-[10px]"
            style={{
              backgroundColor: 'var(--bg-app)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <button
              onClick={() => setViewMode('split')}
              title={tr.viewSplitTip}
              className={`px-1.5 py-0.5 rounded flex items-center gap-0.5 cursor-pointer transition-colors ${
                viewMode === 'split' ? 'bg-sky-500 text-white font-semibold' : 'opacity-65 hover:opacity-100'
              }`}
            >
              <Grid2x2 className="w-2.5 h-2.5" />
              <span>{tr.viewSplit}</span>
            </button>
            <button
              onClick={() => setViewMode('curve')}
              title={tr.viewCurveTip}
              className={`px-1.5 py-0.5 rounded flex items-center gap-0.5 cursor-pointer transition-colors ${
                viewMode === 'curve' ? 'bg-sky-500 text-white font-semibold' : 'opacity-65 hover:opacity-100'
              }`}
            >
              <TrendingUp className="w-2.5 h-2.5" />
              <span>{tr.viewCurve}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Mode 1: Split Per-Tenor Mini Cards with Individual Sparklines */}
      {viewMode === 'split' ? (
        <div
          className={`flex-1 min-h-0 grid grid-cols-3 gap-1.5 ${
            scope === 'all9' ? 'grid-rows-3' : 'grid-rows-2'
          }`}
        >
          {visibleSplitTenors.map((t) => {
            const dir = getDirection(t.changeBp);
            const colorStyle =
              dir === 'up'
                ? 'var(--color-up)'
                : dir === 'down'
                ? 'var(--color-down)'
                : 'var(--text-muted)';
            const bgPill =
              dir === 'up'
                ? 'var(--color-up-bg)'
                : dir === 'down'
                ? 'var(--color-down-bg)'
                : 'var(--bg-card)';
            const isAll9 = scope === 'all9';

            return (
              <button
                key={t.tenor}
                onClick={() => onSelectTenor(t)}
                title={`${tr.treasuryPrefix} ${t.tenor} (${translateSource(t.source, lang)})`}
                className={`rounded-md border text-left flex flex-col justify-between min-h-0 overflow-hidden cursor-pointer transition-colors hover:border-sky-500/50 ${
                  isAll9 ? 'px-2 py-1' : 'px-2 py-1.5 xl:px-2.5 xl:py-2'
                }`}
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {/* Top: Tenor + Yield + bp */}
                {isAll9 ? (
                  <div className="flex items-baseline justify-between gap-1 shrink-0">
                    <div className="flex items-baseline gap-1 min-w-0">
                      <span className="text-[10px] font-bold opacity-75 shrink-0">{t.tenor}</span>
                      <span className="font-mono-num text-[12px] xl:text-[13px] font-bold leading-none">
                        {t.yield !== null ? `${t.yield.toFixed(2)}%` : '--'}
                      </span>
                    </div>
                    <span
                      className="font-mono-num text-[9.5px] xl:text-[10px] font-semibold shrink-0"
                      style={{ color: colorStyle }}
                    >
                      {formatBp(t.changeBp)}
                    </span>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center justify-between gap-1 shrink-0">
                      <span className="text-[11px] xl:text-[12px] font-semibold opacity-80">
                        {tr.treasuryPrefix} {t.tenor}
                      </span>
                      <span
                        className="font-mono-num text-[10px] xl:text-[11px] font-semibold px-1 py-0.2 rounded leading-tight"
                        style={{ backgroundColor: bgPill, color: colorStyle }}
                      >
                        {formatBp(t.changeBp)}
                      </span>
                    </div>
                    <div className="font-mono-num text-[15px] xl:text-[18px] font-bold leading-none my-0.5 shrink-0">
                      {t.yield !== null ? `${t.yield.toFixed(3)}%` : '--'}
                    </div>
                  </>
                )}

                {/* Individual Intraday Curve */}
                <div className={`flex-1 w-full ${isAll9 ? 'min-h-[16px] max-h-[28px]' : 'min-h-[22px] max-h-[42px]'}`}>
                  <TenorSparkline
                    tenor={t.tenor}
                    data={t.sparkline}
                    prevYield={t.prevYield}
                    direction={dir}
                  />
                </div>
              </button>
            );
          })}
        </div>
      ) : (
        /* Mode 2: Cross-Sectional 6M–30Y Yield Curve */
        <>
          <div ref={chartElRef} className="flex-1 min-h-[82px] w-full cursor-pointer" />
          <div
            className="grid grid-cols-6 gap-1 xl:gap-1.5 pt-1.5 shrink-0 border-t"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            {coreTenors.map((t) => {
              const dir = getDirection(t.changeBp);
              const colorStyle =
                dir === 'up'
                  ? { color: 'var(--color-up)' }
                  : dir === 'down'
                  ? { color: 'var(--color-down)' }
                  : { color: 'var(--text-muted)' };
              return (
                <button
                  key={t.tenor}
                  onClick={() => onSelectTenor(t)}
                  title={`${tr.treasuryPrefix} ${t.tenor} · ${tr.tooltipClickHint} (${translateSource(t.source, lang)})`}
                  className="rounded px-1 py-1 text-center cursor-pointer transition-colors hover:bg-sky-500/10"
                  style={{ backgroundColor: 'var(--bg-elevated)' }}
                >
                  <div className="text-[10px] font-semibold opacity-70 leading-tight">{t.tenor}</div>
                  <div className="font-mono-num text-[12px] xl:text-[13px] font-bold leading-tight mt-0.5">
                    {t.yield !== null ? `${t.yield.toFixed(2)}%` : '--'}
                  </div>
                  <div className="font-mono-num text-[10px] font-medium leading-tight mt-0.5" style={colorStyle}>
                    {formatBp(t.changeBp)}
                  </div>
                </button>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
});

import React, { useMemo } from 'react';
import { Bell, Clock } from 'lucide-react';
import type { AiChainMetricId, AiChainMetricSummary, AiChainSnapshot, Lang } from '../types';
import { formatPct, formatPrice, getDirection } from '../utils/format';
import { TEXT } from '../utils/i18n';

interface AiSpotGridProps {
  lang: Lang;
  aiChain?: AiChainSnapshot;
  alertedIds: Set<string>;
  onSelectMetric: (id: AiChainMetricId) => void;
  onQuickAlert: (id: AiChainMetricId, e: React.MouseEvent) => void;
}

const TIER_DOT_CLASS: Record<AiChainMetricSummary['tier'], string> = {
  compute: 'bg-sky-400',
  memory: 'bg-amber-400',
  token: 'bg-violet-400',
};

const SpotSparkline: React.FC<{
  id: string;
  data: number[];
  prevValue: number | null;
  direction: 'up' | 'down' | 'flat';
}> = React.memo(({ id, data, prevValue, direction }) => {
  const { pathD, areaD, lastX, lastY, refY } = useMemo(() => {
    if (!data || data.length < 2) {
      return { pathD: '', areaD: '', lastX: 0, lastY: 0, refY: null };
    }
    const w = 150;
    const h = 24;
    const padY = 2;
    const all = prevValue !== null ? [...data, prevValue] : data;
    const min = Math.min(...all);
    const max = Math.max(...all);
    const span = max - min || Math.max(Math.abs(max) * 0.01, 0.01);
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
      refY: prevValue !== null ? toY(prevValue) : null,
    };
  }, [data, prevValue]);

  if (!pathD) return null;

  const strokeColor =
    direction === 'up'
      ? 'var(--color-up)'
      : direction === 'down'
      ? 'var(--color-down)'
      : 'var(--accent-curve)';
  const gradId = `aisp_${id}`;

  return (
    <svg viewBox="0 0 150 24" preserveAspectRatio="none" className="w-full h-full overflow-visible">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity="0.26" />
          <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
        </linearGradient>
      </defs>
      {refY !== null && (
        <line
          x1="0"
          y1={refY}
          x2="150"
          y2={refY}
          stroke="currentColor"
          strokeOpacity="0.16"
          strokeDasharray="2 2"
          strokeWidth="0.8"
        />
      )}
      <path d={areaD} fill={`url(#${gradId})`} />
      <path
        d={pathD}
        fill="none"
        stroke={strokeColor}
        strokeWidth="1.5"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <circle cx={lastX} cy={lastY} r="2" fill={strokeColor} />
    </svg>
  );
});

export const AiSpotGrid: React.FC<AiSpotGridProps> = React.memo(({
  lang,
  aiChain,
  alertedIds,
  onSelectMetric,
  onQuickAlert,
}) => {
  const t = TEXT[lang];
  const metrics = aiChain?.metrics ?? [];

  if (metrics.length === 0) {
    return (
      <div className="flex-1 min-h-0 surface-card rounded-lg flex items-center justify-center text-xs opacity-60">
        {t.loading}...
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 grid grid-cols-3 grid-rows-2 gap-1.5 xl:gap-2">
      {metrics.map((m) => {
        const dir = getDirection(m.changePct);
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
            : 'var(--bg-elevated)';
        const name = lang === 'zh' ? m.nameZh : m.nameEn;
        const subText = lang === 'zh' ? m.subValueTextZh : m.subValueTextEn;
        const hasSparkline = m.sparkline.length >= 2;
        const formattedMain =
          m.value !== null
            ? `${formatPrice(m.value, m.decimals, m.currency)}${m.unit ?? ''}`
            : '--';
        const isLongValue = formattedMain.length >= 9;

        return (
          <div
            key={m.id}
            role="button"
            tabIndex={0}
            onClick={() => onSelectMetric(m.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelectMetric(m.id);
              }
            }}
            title={`${name} · ${m.source}${m.sourceDate ? ` (${m.sourceDate})` : ''}`}
            className="group surface-card relative rounded-lg px-2 py-1.5 xl:px-2.5 xl:py-1.5 flex flex-col justify-between min-h-0 overflow-hidden cursor-pointer select-none transition-colors hover:border-sky-500/50"
          >
            {/* Top Row: Tier dot + Name + Change% / Alert */}
            <div className="flex items-center justify-between gap-1 shrink-0 min-w-0">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${TIER_DOT_CLASS[m.tier]}`} />
                <span className="text-[11px] xl:text-[12px] font-semibold truncate leading-tight">
                  {name}
                </span>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {m.stale && m.value !== null && (
                  <Clock
                    className="w-2.5 h-2.5 text-amber-400/80 group-hover:hidden"
                    aria-label={t.aiSpotStaleTip}
                  />
                )}
                {alertedIds.has(m.id) && (
                  <Bell className="w-2.5 h-2.5 text-amber-400 group-hover:hidden" />
                )}
                <button
                  onClick={(e) => onQuickAlert(m.id, e)}
                  title={t.cardSetAlert}
                  className="hidden group-hover:flex p-0.5 rounded hover:bg-amber-500/20 text-amber-400 cursor-pointer"
                >
                  <Bell className="w-3 h-3" />
                </button>
                <span
                  className="font-mono-num text-[9.5px] xl:text-[10.5px] font-semibold px-1 py-0.2 rounded leading-tight group-hover:hidden"
                  style={{ backgroundColor: bgPill, color: colorStyle }}
                >
                  {m.changePct !== null ? formatPct(m.changePct) : m.sourceDate?.slice(5) ?? '--'}
                </span>
              </div>
            </div>

            {/* Middle Row: Primary Value + Sub-metric */}
            <div className="flex items-baseline justify-between gap-1.5 shrink-0 my-0.5 min-w-0">
              <span
                className={`font-mono-num font-bold leading-none tracking-tight whitespace-nowrap ${
                  isLongValue ? 'text-[13px] xl:text-[15px]' : 'text-[14px] xl:text-[17px]'
                }`}
              >
                {formattedMain}
              </span>
              {subText && (
                <span
                  className="font-mono-num text-[9.5px] xl:text-[10.5px] truncate leading-none"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  {subText}
                </span>
              )}
            </div>

            {/* Bottom Row: Sparkline OR Cold-Start Range Bar OR Source Date */}
            <div className="flex-1 min-h-[16px] max-h-[28px] w-full flex flex-col justify-end">
              {hasSparkline ? (
                <SpotSparkline
                  id={m.id}
                  data={m.sparkline}
                  prevValue={m.prevValue}
                  direction={dir}
                />
              ) : m.rangeBar ? (
                <div className="flex items-center gap-1.5 text-[9px] font-mono-num opacity-75">
                  <span className="shrink-0">{m.rangeBar.lowLabel}</span>
                  <div
                    className="flex-1 h-1.5 rounded-full relative overflow-hidden"
                    style={{ backgroundColor: 'var(--bg-elevated)' }}
                  >
                    <div
                      className="absolute top-0 bottom-0 left-0 rounded-full opacity-55"
                      style={{
                        width: `${Math.max(8, Math.min(95, m.rangeBar.pct))}%`,
                        backgroundColor:
                          m.tier === 'token'
                            ? '#a78bfa'
                            : m.tier === 'memory'
                            ? '#fbbf24'
                            : '#38bdf8',
                      }}
                    />
                  </div>
                  <span className="shrink-0">{m.rangeBar.highLabel}</span>
                </div>
              ) : (
                <div
                  className="flex items-center justify-between text-[9px] font-mono-num opacity-55 truncate"
                  style={{ color: 'var(--text-muted)' }}
                >
                  <span className="truncate">{m.source}</span>
                  <span>{m.sourceDate ?? '--'}</span>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
});

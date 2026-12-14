import React, { useMemo } from 'react';
import { Bell, GripVertical, X } from 'lucide-react';
import type { AssetDefinition, Lang, QuoteData } from '../types';
import { formatDelta, formatPct, formatPrice, getDirection, getStatusLabel } from '../utils/format';
import { getAssetDisplayName, TEXT, translateSource, translateSubLabel } from '../utils/i18n';

interface AssetCardProps {
  lang: Lang;
  asset: AssetDefinition;
  quote?: QuoteData;
  flash?: 'up' | 'down';
  hasAlert?: boolean;
  compact?: boolean;
  isDragging?: boolean;
  isDragOver?: boolean;
  onSelect: (asset: AssetDefinition) => void;
  onQuickAlert: (id: string, e: React.MouseEvent) => void;
  onRemove: (id: string, e: React.MouseEvent) => void;
  onDragStart: (id: string) => void;
  onDragEnter: (id: string) => void;
  onDragEnd: () => void;
  onDrop: (id: string) => void;
}

const SparklineSvg: React.FC<{
  data: number[];
  prevClose: number | null;
  direction: 'up' | 'down' | 'flat';
  id: string;
}> = React.memo(({ data, prevClose, direction, id }) => {
  const { pathD, areaD, lastX, lastY, refY } = useMemo(() => {
    if (!data || data.length < 2) {
      return { pathD: '', areaD: '', lastX: 0, lastY: 0, refY: null };
    }
    const w = 160;
    const h = 34;
    const padY = 3;
    const all = prevClose !== null ? [...data, prevClose] : data;
    const min = Math.min(...all);
    const max = Math.max(...all);
    const span = max - min || 1;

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
      refY: prevClose !== null ? toY(prevClose) : null,
    };
  }, [data, prevClose]);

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
      : 'var(--color-flat)';
  const gradId = `sp_${id.replace(/[^a-zA-Z0-9]/g, '')}`;

  return (
    <svg viewBox="0 0 160 34" preserveAspectRatio="none" className="w-full h-full overflow-visible">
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
          x2="160"
          y2={refY}
          stroke="currentColor"
          strokeOpacity="0.16"
          strokeDasharray="2 2"
          strokeWidth="0.8"
        />
      )}
      <path d={areaD} fill={`url(#${gradId})`} />
      <path d={pathD} fill="none" stroke={strokeColor} strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <circle cx={lastX} cy={lastY} r="2.2" fill={strokeColor} />
    </svg>
  );
});

export const AssetCard: React.FC<AssetCardProps> = React.memo(({
  lang,
  asset,
  quote,
  flash,
  hasAlert,
  compact,
  isDragging,
  isDragOver,
  onSelect,
  onQuickAlert,
  onRemove,
  onDragStart,
  onDragEnter,
  onDragEnd,
  onDrop,
}) => {
  const t = TEXT[lang];
  const displayName = getAssetDisplayName(asset, lang);
  const dir = getDirection(quote?.changePct);
  const statusInfo = getStatusLabel(quote?.status ?? 'closed', lang);
  const priceColor =
    dir === 'up'
      ? 'var(--color-up)'
      : dir === 'down'
      ? 'var(--color-down)'
      : 'var(--text-primary)';
  const badgeBg =
    dir === 'up'
      ? 'var(--color-up-bg)'
      : dir === 'down'
      ? 'var(--color-down-bg)'
      : 'var(--bg-elevated)';

  // Compute day range position (0..100%)
  let rangePct: number | null = null;
  if (
    quote &&
    quote.price !== null &&
    quote.high !== null &&
    quote.low !== null &&
    quote.high > quote.low
  ) {
    rangePct = Math.max(0, Math.min(100, ((quote.price - quote.low) / (quote.high - quote.low)) * 100));
  }

  const priceText = formatPrice(quote?.price, asset.decimals, asset.currency);
  const isLongPrice = priceText.length >= 9;

  return (
    <div
      draggable
      onDragStart={() => onDragStart(asset.id)}
      onDragEnter={() => onDragEnter(asset.id)}
      onDragOver={(e) => e.preventDefault()}
      onDragEnd={onDragEnd}
      onDrop={(e) => {
        e.preventDefault();
        onDrop(asset.id);
      }}
      onClick={() => onSelect(asset)}
      className={`group surface-card relative rounded-lg cursor-pointer select-none flex flex-col justify-between min-h-0 h-full overflow-hidden ${
        compact ? 'px-2 py-1.5 xl:px-2.5 xl:py-2' : 'px-2.5 py-2 xl:px-3 xl:py-2.5'
      } ${flash === 'up' ? 'flash-up' : flash === 'down' ? 'flash-down' : ''} ${
        isDragging ? 'opacity-45 scale-[0.98]' : ''
      } ${isDragOver ? 'ring-2 ring-sky-400/80 border-sky-400/70' : ''}`}
    >
      {/* Top Row: Name + Short Code + Status + Hover Actions */}
      <div className="flex items-center justify-between gap-1 shrink-0 min-w-0">
        <div className="flex items-center gap-1 min-w-0">
          <GripVertical className="w-3 h-3 opacity-0 group-hover:opacity-45 shrink-0 -ml-1 cursor-grab transition-opacity" />
          <span className="text-[12px] xl:text-[13px] font-semibold truncate leading-tight">
            {displayName}
          </span>
          <span
            className="hidden 2xl:inline text-[10px] font-mono-num shrink-0"
            style={{ color: 'var(--text-muted)' }}
          >
            {asset.shortCode}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {/* Status Dot */}
          <span
            className="inline-flex items-center gap-1 text-[9px] xl:text-[10px] group-hover:hidden"
            style={{ color: 'var(--text-muted)' }}
            title={t.cardStatusTip(statusInfo.text, translateSource(quote?.source, lang))}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${statusInfo.dotClass}`} />
            <span className="hidden xl:inline">{statusInfo.text}</span>
          </span>

          {/* Alert Active Indicator */}
          {hasAlert && (
            <Bell className="w-3 h-3 text-amber-400 group-hover:hidden" />
          )}

          {/* Quick Hover Actions */}
          <div className="hidden group-hover:flex items-center gap-0.5">
            <button
              onClick={(e) => onQuickAlert(asset.id, e)}
              title={t.cardSetAlert}
              className="p-0.5 rounded hover:bg-amber-500/20 text-amber-400 cursor-pointer"
            >
              <Bell className="w-3 h-3" />
            </button>
            <button
              onClick={(e) => onRemove(asset.id, e)}
              title={t.cardRemove}
              className="p-0.5 rounded hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>

      {/* Price & Change Row */}
      <div className="flex items-baseline justify-between gap-1 shrink-0 my-0.5 xl:my-1">
        <div className="min-w-0">
          <div
            className={`font-mono-num font-bold leading-none tracking-tight whitespace-nowrap ${
              isLongPrice
                ? 'text-[14px] xl:text-[17px] 2xl:text-[19px]'
                : compact
                ? 'text-[16px] xl:text-[19px] 2xl:text-[21px]'
                : 'text-[17px] xl:text-[20px] 2xl:text-[22px]'
            }`}
          >
            {priceText}
            {asset.unit && (
              <span className="text-[10px] font-normal opacity-60 ml-0.5">{asset.unit}</span>
            )}
          </div>
          {/* Sub-quote (e.g., Onshore USD/CNY inside USD/CNH card) */}
          {quote?.subQuote && (
            <div
              className="font-mono-num text-[10px] leading-tight mt-0.5 truncate"
              style={{ color: 'var(--text-secondary)' }}
            >
              {translateSubLabel(quote.subQuote.label, lang)} {quote.subQuote.price.toFixed(4)}
            </div>
          )}
          {/* Sub-text (e.g., 1M / 1Y return on Indium daily spot) */}
          {!quote?.subQuote && quote?.subText && (
            <div
              className="font-mono-num text-[9.5px] leading-tight mt-0.5 truncate"
              style={{ color: 'var(--text-secondary)' }}
            >
              {quote.subText}
            </div>
          )}
        </div>

        <div className="flex flex-col items-end shrink-0">
          <span
            className="font-mono-num text-[10.5px] xl:text-[12px] font-semibold px-1.5 py-0.5 rounded leading-none"
            style={{ backgroundColor: badgeBg, color: priceColor }}
          >
            {formatPct(quote?.changePct)}
          </span>
          {!compact && !isLongPrice && quote?.change !== null && quote?.change !== undefined && (
            <span
              className="hidden xl:inline font-mono-num text-[10px] mt-0.5 leading-none opacity-80"
              style={{ color: priceColor }}
            >
              {formatDelta(quote.change, asset.decimals)}
            </span>
          )}
        </div>
      </div>

      {/* Sparkline + Optional Day Range */}
      <div className="flex-1 min-h-[22px] max-h-[46px] w-full flex flex-col justify-end">
        <div className="flex-1 min-h-[18px] w-full">
          <SparklineSvg
            id={asset.id}
            data={quote?.sparkline ?? []}
            prevClose={quote?.prevClose ?? null}
            direction={dir}
          />
        </div>
        {!compact && rangePct !== null && (
          <div className="hidden 2xl:flex items-center gap-1.5 mt-1 text-[9px] font-mono-num opacity-65">
            <span>{formatPrice(quote?.low, asset.decimals)}</span>
            <div className="flex-1 h-1 rounded-full relative overflow-hidden" style={{ backgroundColor: 'var(--bg-elevated)' }}>
              <div
                className="absolute top-0 bottom-0 w-1.5 rounded-full -ml-[3px]"
                style={{ left: `${rangePct}%`, backgroundColor: priceColor }}
              />
            </div>
            <span>{formatPrice(quote?.high, asset.decimals)}</span>
          </div>
        )}
      </div>
    </div>
  );
});

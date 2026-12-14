import React, { useEffect, useState } from 'react';
import { Bell, BellOff, Plus, Trash2, Volume2, X } from 'lucide-react';
import type { AiChainSnapshot, AlertCondition, AlertRule, AssetDefinition, Lang, QuoteData, TriggeredAlertEvent } from '../types';
import { formatPrice } from '../utils/format';
import { getAssetDisplayName, TEXT } from '../utils/i18n';

interface AlertsDrawerProps {
  lang: Lang;
  open: boolean;
  initialAssetId?: string | null;
  watchlist: AssetDefinition[];
  quotes?: Record<string, QuoteData>;
  aiChain?: AiChainSnapshot;
  rules: AlertRule[];
  events: TriggeredAlertEvent[];
  onClose: () => void;
  onAddRule: (rule: Omit<AlertRule, 'id'>) => void;
  onToggleRule: (id: string) => void;
  onRemoveRule: (id: string) => void;
  onClearEvents: () => void;
}

const CONDITION_KEYS: AlertCondition[] = ['price_above', 'price_below', 'pct_above', 'pct_below'];

export const AlertsDrawer: React.FC<AlertsDrawerProps> = ({
  lang,
  open,
  initialAssetId,
  watchlist,
  quotes,
  aiChain,
  rules,
  events,
  onClose,
  onAddRule,
  onToggleRule,
  onRemoveRule,
  onClearEvents,
}) => {
  const t = TEXT[lang];
  const [assetId, setAssetId] = useState(initialAssetId || watchlist[0]?.id || '');
  const [condition, setCondition] = useState<AlertCondition>('price_above');
  const [threshold, setThreshold] = useState('');
  const [sound, setSound] = useState(true);

  const aiMetrics = aiChain?.metrics ?? [];

  useEffect(() => {
    if (initialAssetId) {
      setAssetId(initialAssetId);
      const q = quotes?.[initialAssetId];
      if (q?.price != null) {
        setThreshold(String(Number((q.price * 1.01).toFixed(q.decimals))));
      } else {
        const m = aiMetrics.find((item) => item.id === initialAssetId);
        if (m?.value != null) {
          setThreshold(String(Number((m.value * 1.01).toFixed(m.decimals))));
        }
      }
    }
  }, [initialAssetId, open]);

  if (!open) return null;

  const selectedAsset = watchlist.find((a) => a.id === assetId);
  const selectedAiMetric = !selectedAsset ? aiMetrics.find((m) => m.id === assetId) : undefined;
  const fallbackAsset = !selectedAsset && !selectedAiMetric ? watchlist[0] : selectedAsset;
  const selectedId = fallbackAsset?.id ?? selectedAiMetric?.id ?? '';
  const selectedDecimals = fallbackAsset?.decimals ?? selectedAiMetric?.decimals ?? 2;
  const currentPrice = fallbackAsset
    ? quotes?.[fallbackAsset.id]?.price
    : selectedAiMetric?.value;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(threshold);
    if (!selectedId || !Number.isFinite(num)) return;
    const assetName = fallbackAsset
      ? getAssetDisplayName(fallbackAsset, lang)
      : selectedAiMetric
      ? lang === 'zh'
        ? selectedAiMetric.nameZh
        : selectedAiMetric.nameEn
      : selectedId;
    onAddRule({
      assetId: selectedId,
      assetName,
      condition,
      threshold: num,
      enabled: true,
      sound,
    });
    setThreshold('');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[1px] flex justify-end" onClick={onClose}>
      <div
        className="w-full max-w-md h-full border-l shadow-2xl flex flex-col"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-bold">{t.alertsTitle}</h2>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-slate-500/20 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Create Alert Form */}
        <form onSubmit={handleSubmit} className="p-3.5 border-b space-y-2.5 shrink-0" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={selectedId}
              onChange={(e) => {
                setAssetId(e.target.value);
                setThreshold('');
              }}
              className="h-8 px-2 rounded-md border text-xs outline-none"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              <optgroup label={t.alertGroupWatchlist}>
                {watchlist.map((a) => (
                  <option key={a.id} value={a.id}>
                    {getAssetDisplayName(a, lang)} ({a.shortCode})
                  </option>
                ))}
              </optgroup>
              {aiMetrics.length > 0 && (
                <optgroup label={t.alertGroupAiSpot}>
                  {aiMetrics.map((m) => (
                    <option key={m.id} value={m.id}>
                      {lang === 'zh' ? m.nameZh : m.nameEn} ({m.shortCode})
                    </option>
                  ))}
                </optgroup>
              )}
            </select>

            <select
              value={condition}
              onChange={(e) => setCondition(e.target.value as AlertCondition)}
              className="h-8 px-2 rounded-md border text-xs outline-none"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              {CONDITION_KEYS.map((k) => (
                <option key={k} value={k}>
                  {t.conditions[k]}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="number"
              step="any"
              required
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
              placeholder={
                condition.startsWith('price')
                  ? `${t.currentPriceHint} ${formatPrice(currentPrice, selectedDecimals)}`
                  : t.pctHint
              }
              className="flex-1 h-8 px-2.5 rounded-md border text-xs font-mono-num outline-none"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-strong)',
              }}
            />
            <label className="flex items-center gap-1 text-xs cursor-pointer select-none opacity-80">
              <input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} />
              <Volume2 className="w-3.5 h-3.5" />
            </label>
            <button
              type="submit"
              className="h-8 px-3 rounded-md bg-amber-500 hover:bg-amber-600 text-slate-950 font-semibold text-xs flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.createAlert}
            </button>
          </div>
        </form>

        {/* Active Rules + Triggered Log */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold opacity-65">
              {t.configuredAlerts} ({rules.length})
            </div>
            {rules.length === 0 && (
              <div className="text-xs opacity-50 py-4 text-center">{t.noAlerts}</div>
            )}
            {rules.map((r) => {
              const assetObj = watchlist.find((a) => a.id === r.assetId);
              const aiObj = !assetObj ? aiMetrics.find((m) => m.id === r.assetId) : undefined;
              const name = assetObj
                ? getAssetDisplayName(assetObj, lang)
                : aiObj
                ? lang === 'zh'
                  ? aiObj.nameZh
                  : aiObj.nameEn
                : r.assetName;
              return (
                <div
                  key={r.id}
                  className="flex items-center justify-between px-3 py-2 rounded-lg border text-xs"
                  style={{
                    backgroundColor: 'var(--bg-elevated)',
                    borderColor: 'var(--border-subtle)',
                    opacity: r.enabled ? 1 : 0.5,
                  }}
                >
                  <div>
                    <div className="font-semibold">{name}</div>
                    <div className="text-[11px] font-mono-num opacity-75">
                      {t.conditions[r.condition]} <b>{r.threshold}</b>
                      {r.condition.startsWith('pct') ? '%' : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => onToggleRule(r.id)}
                      className="p-1.5 rounded hover:bg-slate-500/20 cursor-pointer"
                      title={r.enabled ? t.pauseAlert : t.enableAlert}
                    >
                      {r.enabled ? <Bell className="w-3.5 h-3.5 text-amber-400" /> : <BellOff className="w-3.5 h-3.5" />}
                    </button>
                    <button
                      onClick={() => onRemoveRule(r.id)}
                      className="p-1.5 rounded hover:bg-rose-500/20 text-rose-400 cursor-pointer"
                      title={t.delete}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold opacity-65">
                {t.recentTriggers} ({events.length})
              </span>
              {events.length > 0 && (
                <button onClick={onClearEvents} className="text-[11px] text-sky-400 hover:underline cursor-pointer">
                  {t.clear}
                </button>
              )}
            </div>
            {events.length === 0 && <div className="text-xs opacity-50 py-3 text-center">{t.noTriggers}</div>}
            {events.map((ev) => (
              <div
                key={ev.id}
                className="px-3 py-2 rounded-lg border border-amber-500/30 bg-amber-500/10 text-xs"
              >
                <div className="font-medium text-amber-300">{ev.message}</div>
                <div className="text-[10px] font-mono-num opacity-65 mt-0.5">
                  {new Date(ev.timestamp).toLocaleTimeString('en-GB', { hour12: false })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

import React, { useEffect, useState } from 'react';
import { RotateCcw, Save, ShieldCheck, X } from 'lucide-react';
import type { AiChainFeedHealth, AiChainSnapshot, Lang, SnapshotPayload } from '../types';
import { TEXT, translateSource } from '../utils/i18n';

interface SettingsModalProps {
  lang: Lang;
  open: boolean;
  proxyInfo?: SnapshotPayload['proxyInfo'];
  aiFeeds?: AiChainSnapshot['feeds'];
  onClose: () => void;
  onResetWatchlist: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  lang,
  open,
  proxyInfo,
  aiFeeds,
  onClose,
  onResetWatchlist,
}) => {
  const t = TEXT[lang];
  const [proxyMode, setProxyMode] = useState<'auto' | 'manual' | 'direct'>('auto');
  const [manualProxy, setManualProxy] = useState('http://127.0.0.1:7890');
  const [pollIntervalMs, setPollIntervalMs] = useState(6000);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    if (!open) return;
    setSavedMsg('');
    fetch('/api/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => {
        if (!cfg) return;
        setProxyMode(cfg.proxyMode ?? 'auto');
        if (cfg.activeProxy) setManualProxy(cfg.activeProxy);
        if (cfg.pollIntervalMs) setPollIntervalMs(cfg.pollIntervalMs);
      })
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ proxyMode, manualProxy, pollIntervalMs }),
      });
      if (res.ok) {
        setSavedMsg(t.savedDone);
        setTimeout(() => setSavedMsg(''), 2000);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-xl border shadow-2xl overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-card)',
          borderColor: 'var(--border-strong)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-sky-400" />
            <h2 className="text-sm font-bold">{t.settingsTitle}</h2>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-slate-500/20 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 text-xs">
          {/* Live Status Card */}
          <div
            className="p-3 rounded-lg border space-y-1.5"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex justify-between gap-2">
              <span className="opacity-70">{t.domesticFeedLabel}</span>
              <span className={proxyInfo?.domesticOk ? 'text-emerald-400 font-semibold shrink-0' : 'text-rose-400 shrink-0'}>
                {proxyInfo?.domesticOk ? t.domesticOk : t.domesticErr}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="opacity-70">{t.cryptoSourceLabel}</span>
              <span className="font-mono-num font-semibold text-sky-400 shrink-0">
                {translateSource(proxyInfo?.cryptoSource, lang)}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="opacity-70">{t.activeProxyLabel}</span>
              <span className="font-mono-num shrink-0">{proxyInfo?.activeProxy ?? t.noProxy}</span>
            </div>
            {aiFeeds && (
              <div className="pt-1.5 mt-1.5 border-t space-y-1" style={{ borderColor: 'var(--border-subtle)' }}>
                {(
                  [
                    { label: t.aiFeedsCompute, feed: aiFeeds.compute },
                    { label: t.aiFeedsMemory, feed: aiFeeds.memory },
                    { label: t.aiFeedsToken, feed: aiFeeds.token },
                  ] as Array<{ label: string; feed: AiChainFeedHealth }>
                ).map(({ label, feed }) => (
                  <div key={label} className="flex justify-between gap-2 text-[11px]">
                    <span className="opacity-65 truncate">{label}</span>
                    <span
                      className={`font-mono-num shrink-0 font-medium ${
                        feed.ok
                          ? 'text-emerald-400'
                          : feed.sourceDate
                          ? 'text-amber-400'
                          : 'opacity-55'
                      }`}
                      title={feed.error}
                    >
                      {feed.ok
                        ? `${t.aiFeedLive}${feed.sourceDate ? ` · ${feed.sourceDate.slice(5)}` : ''}`
                        : feed.sourceDate
                        ? `${t.aiFeedCached} (${feed.sourceDate.slice(5)})`
                        : t.aiFeedInit}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Proxy Mode */}
          <div className="space-y-1.5">
            <label className="font-semibold block">{t.proxyModeLabel}</label>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { k: 'auto', label: t.proxyAuto },
                  { k: 'direct', label: t.proxyDirect },
                  { k: 'manual', label: t.proxyManual },
                ] as const
              ).map((m) => (
                <button
                  key={m.k}
                  onClick={() => setProxyMode(m.k)}
                  className={`py-1.5 px-2 rounded-md border text-[11px] font-medium cursor-pointer ${
                    proxyMode === m.k ? 'border-sky-500 bg-sky-500/15 text-sky-400' : ''
                  }`}
                  style={{ borderColor: proxyMode === m.k ? undefined : 'var(--border-subtle)' }}
                >
                  {m.label}
                </button>
              ))}
            </div>
            {proxyMode === 'manual' && (
              <input
                value={manualProxy}
                onChange={(e) => setManualProxy(e.target.value)}
                placeholder="http://127.0.0.1:7890"
                className="w-full h-8 px-2.5 mt-1.5 rounded-md border font-mono-num outline-none"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-strong)',
                }}
              />
            )}
            <p className="text-[11px] opacity-60">{t.proxyNote}</p>
          </div>

          {/* Poll Interval */}
          <div className="space-y-1.5">
            <label className="font-semibold block">{t.pollIntervalLabel}</label>
            <div className="grid grid-cols-4 gap-1.5">
              {[3000, 6000, 10000, 30000].map((ms) => (
                <button
                  key={ms}
                  onClick={() => setPollIntervalMs(ms)}
                  className={`py-1.5 rounded-md border font-mono-num cursor-pointer ${
                    pollIntervalMs === ms ? 'border-sky-500 bg-sky-500/15 text-sky-400 font-semibold' : ''
                  }`}
                  style={{ borderColor: pollIntervalMs === ms ? undefined : 'var(--border-subtle)' }}
                >
                  {ms / 1000} {t.secUnit}
                </button>
              ))}
            </div>
          </div>

          {/* Actions */}
          <div className="pt-2 border-t flex items-center justify-between" style={{ borderColor: 'var(--border-subtle)' }}>
            <button
              onClick={() => {
                onResetWatchlist();
                setSavedMsg(t.resetDone);
              }}
              className="h-8 px-2.5 rounded-md border text-[11px] flex items-center gap-1.5 hover:border-rose-400/60 hover:text-rose-400 cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {t.resetDefault}
            </button>

            <div className="flex items-center gap-2">
              {savedMsg && <span className="text-emerald-400 text-[11px]">{savedMsg}</span>}
              <button
                onClick={handleSave}
                disabled={saving}
                className="h-8 px-3.5 rounded-md bg-sky-500 hover:bg-sky-600 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                {t.saveApply}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

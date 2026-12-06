import React, { useEffect, useState } from 'react';
import { Check, Loader2, Plus, Search, X } from 'lucide-react';
import type { AssetDefinition, AssetGroup, Lang, SearchResultItem } from '../types';
import { getAssetDisplayName, TEXT } from '../utils/i18n';
import { QUICK_ADD_PRESETS } from '../utils/storage';

interface AddSymbolModalProps {
  lang: Lang;
  open: boolean;
  existingIds: Set<string>;
  existingCodes: Set<string>;
  onClose: () => void;
  onAdd: (asset: AssetDefinition) => void;
}

const GROUP_KEYS: AssetGroup[] = ['commodities', 'fx', 'indices', 'semis', 'crypto', 'custom'];

export const AddSymbolModal: React.FC<AddSymbolModalProps> = ({
  lang,
  open,
  existingCodes,
  onClose,
  onAdd,
}) => {
  const t = TEXT[lang];
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState<AssetGroup>('semis');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setResults([]);
      setActiveIdx(0);
      return;
    }
  }, [open]);

  useEffect(() => {
    setActiveIdx(0);
  }, [results]);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      return;
    }
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        if (res.ok) {
          const json = (await res.json()) as { items?: SearchResultItem[] };
          setResults(json.items ?? []);
        }
      } finally {
        setLoading(false);
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [query]);

  if (!open) return null;

  const handleAddSearchItem = (item: SearchResultItem) => {
    const id = `custom_${item.provider}_${item.providerCode.replace(/[^a-zA-Z0-9]/g, '_')}`;
    const isCrypto = item.provider === 'crypto';
    onAdd({
      id,
      name: item.name.replace(/\s*\(.*\)$/, ''),
      shortCode: item.code,
      group: isCrypto ? 'crypto' : group,
      provider: item.provider,
      providerCode: item.providerCode,
      decimals: 2,
      currency: isCrypto ? '$' : undefined,
      session: isCrypto ? 'crypto' : 'us_equity',
    });
  };

  const handleAddPreset = (preset: Omit<AssetDefinition, 'id'>) => {
    const id = `preset_${preset.shortCode.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    onAdd({ id, ...preset });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[2px] flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-xl border shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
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
          <div>
            <h2 className="text-sm font-bold">{t.addModalTitle}</h2>
            <p className="text-[11px] opacity-65 mt-0.5">{t.addModalSub}</p>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-slate-500/20 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search Input + Target Group */}
        <div className="p-3.5 space-y-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-center gap-2">
            <div
              className="flex-1 flex items-center gap-2 px-3 h-9 rounded-lg border"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-strong)',
              }}
            >
              <Search className="w-4 h-4 opacity-55 shrink-0" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (results.length === 0) return;
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setActiveIdx((i) => (i + 1) % results.length);
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setActiveIdx((i) => (i - 1 + results.length) % results.length);
                  } else if (e.key === 'Enter') {
                    e.preventDefault();
                    const picked = results[activeIdx];
                    if (picked && !existingCodes.has(picked.providerCode)) {
                      handleAddSearchItem(picked);
                    }
                  }
                }}
                placeholder={t.searchPlaceholder}
                className="w-full bg-transparent text-xs outline-none"
              />
              {loading && <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400" />}
            </div>

            <select
              value={group}
              onChange={(e) => setGroup(e.target.value as AssetGroup)}
              className="h-9 px-2.5 rounded-lg border text-xs outline-none cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              {GROUP_KEYS.map((gk) => (
                <option key={gk} value={gk}>
                  {t.putInGroup}{t.groups[gk]}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Results or Quick Presets */}
        <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
          {query.trim() ? (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold opacity-60">{t.searchResults}</div>
              {results.length === 0 && !loading && (
                <div className="text-xs opacity-60 py-6 text-center">{t.noSearchResults}</div>
              )}
              {results.map((item, idx) => {
                const added = existingCodes.has(item.providerCode);
                const isActive = idx === activeIdx;
                return (
                  <div
                    key={`${item.provider}_${item.providerCode}`}
                    onMouseEnter={() => setActiveIdx(idx)}
                    className={`flex items-center justify-between px-3 py-2 rounded-lg border transition-colors ${
                      isActive ? 'border-sky-500/70' : ''
                    }`}
                    style={{
                      backgroundColor: 'var(--bg-elevated)',
                      borderColor: isActive ? undefined : 'var(--border-subtle)',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{item.name}</div>
                      <div className="text-[10px] font-mono-num opacity-65">
                        {item.code} · {item.market} · ID: {item.providerCode}
                      </div>
                    </div>
                    <button
                      disabled={added}
                      onClick={() => handleAddSearchItem(item)}
                      className={`h-7 px-2.5 rounded-md text-xs font-medium flex items-center gap-1 shrink-0 ${
                        added
                          ? 'opacity-50 cursor-default bg-emerald-500/15 text-emerald-400'
                          : 'bg-sky-500 hover:bg-sky-600 text-white cursor-pointer'
                      }`}
                    >
                      {added ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                      {added ? t.added : t.addBtn}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold opacity-65">{t.quickPresets}</div>
              <div className="grid grid-cols-2 gap-2">
                {QUICK_ADD_PRESETS.map((p) => {
                  const added = existingCodes.has(p.providerCode);
                  const displayName = getAssetDisplayName({ id: p.providerCode, ...p }, lang);
                  return (
                    <button
                      key={p.providerCode}
                      disabled={added}
                      onClick={() => handleAddPreset(p)}
                      className={`flex items-center justify-between px-3 py-2 rounded-lg border text-left transition-colors ${
                        added
                          ? 'opacity-50 cursor-default'
                          : 'cursor-pointer hover:border-sky-500/60'
                      }`}
                      style={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{displayName}</div>
                        <div className="text-[10px] font-mono-num opacity-60">{p.shortCode}</div>
                      </div>
                      {added ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                      ) : (
                        <Plus className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

import { useCallback, useEffect, useRef, useState } from 'react';
import type { AiChainSnapshot, AlertRule, Lang, QuoteData, TriggeredAlertEvent } from '../types';
import { formatPct, formatPrice, playAlertBeep } from '../utils/format';
import { TEXT } from '../utils/i18n';
import { loadAlerts, saveAlerts } from '../utils/storage';

interface MonitorPoint {
  price: number;
  changePct: number | null;
  decimals: number;
  currency?: string;
  lowFreq?: boolean;
  valueKey?: string;
}

export function useAlerts(
  quotes: Record<string, QuoteData> | undefined,
  lang: Lang = 'zh',
  aiChain?: AiChainSnapshot
) {
  const [rules, setRules] = useState<AlertRule[]>(() => loadAlerts());
  const [events, setEvents] = useState<TriggeredAlertEvent[]>([]);
  const [activeToast, setActiveToast] = useState<TriggeredAlertEvent | null>(null);
  const cooldownRef = useRef<Record<string, number>>({});
  const lowFreqTriggeredKeyRef = useRef<Record<string, string>>({});

  useEffect(() => {
    saveAlerts(rules);
  }, [rules]);

  const addRule = useCallback((rule: Omit<AlertRule, 'id'>) => {
    setRules((prev) => [
      { ...rule, id: `alert_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` },
      ...prev,
    ]);
  }, []);

  const toggleRule = useCallback((id: string) => {
    delete lowFreqTriggeredKeyRef.current[id];
    delete cooldownRef.current[id];
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)));
  }, []);

  const removeRule = useCallback((id: string) => {
    delete lowFreqTriggeredKeyRef.current[id];
    delete cooldownRef.current[id];
    setRules((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const clearEvents = useCallback(() => setEvents([]), []);
  const dismissToast = useCallback(() => setActiveToast(null), []);

  useEffect(() => {
    if ((!quotes && !aiChain) || rules.length === 0) return;
    const now = Date.now();

    const monitorMap: Record<string, MonitorPoint> = {};
    if (quotes) {
      for (const [id, q] of Object.entries(quotes)) {
        if (q.price === null) continue;
        monitorMap[id] = {
          price: q.price,
          changePct: q.changePct,
          decimals: q.decimals,
          currency: q.currency,
        };
      }
    }
    if (aiChain) {
      for (const m of aiChain.metrics) {
        if (m.value === null) continue;
        monitorMap[m.id] = {
          price: m.value,
          changePct: m.changePct,
          decimals: m.decimals,
          currency: m.currency,
          lowFreq: true,
          valueKey: `${m.sourceDate ?? ''}:${m.value}:${m.changePct ?? ''}`,
        };
      }
    }

    for (const rule of rules) {
      if (!rule.enabled) continue;
      const pt = monitorMap[rule.assetId];
      if (!pt) continue;

      if (pt.lowFreq && pt.valueKey) {
        // Low-frequency spot metrics: trigger at most once per distinct value/trading-day snapshot
        if (lowFreqTriggeredKeyRef.current[rule.id] === pt.valueKey) continue;
      } else {
        // 60s cooldown per high-frequency rule so it doesn't spam every 3s
        const last = cooldownRef.current[rule.id] ?? 0;
        if (now - last < 60_000) continue;
      }

      let matched = false;
      let detail = '';
      let dir: 'up' | 'down' = 'up';

      const t = TEXT[lang];
      if (rule.condition === 'price_above' && pt.price >= rule.threshold) {
        matched = true;
        dir = 'up';
        detail = t.triggerPriceAbove(formatPrice(pt.price, pt.decimals, pt.currency), rule.threshold);
      } else if (rule.condition === 'price_below' && pt.price <= rule.threshold) {
        matched = true;
        dir = 'down';
        detail = t.triggerPriceBelow(formatPrice(pt.price, pt.decimals, pt.currency), rule.threshold);
      } else if (rule.condition === 'pct_above' && pt.changePct !== null && pt.changePct >= rule.threshold) {
        matched = true;
        dir = 'up';
        detail = t.triggerPctAbove(formatPct(pt.changePct), rule.threshold);
      } else if (rule.condition === 'pct_below' && pt.changePct !== null && pt.changePct <= -Math.abs(rule.threshold)) {
        matched = true;
        dir = 'down';
        detail = t.triggerPctBelow(formatPct(pt.changePct), rule.threshold);
      }

      if (matched) {
        if (pt.lowFreq && pt.valueKey) {
          lowFreqTriggeredKeyRef.current[rule.id] = pt.valueKey;
        } else {
          cooldownRef.current[rule.id] = now;
        }
        const evt: TriggeredAlertEvent = {
          id: `evt_${now}_${rule.id}`,
          ruleId: rule.id,
          assetId: rule.assetId,
          assetName: rule.assetName,
          message: `${rule.assetName} · ${detail}`,
          timestamp: now,
        };
        setEvents((prev) => [evt, ...prev].slice(0, 30));
        setActiveToast(evt);
        setRules((prev) => prev.map((r) => (r.id === rule.id ? { ...r, triggeredAt: now } : r)));
        if (rule.sound) playAlertBeep(dir);
      }
    }
  }, [quotes, aiChain, rules, lang]);

  return {
    rules,
    events,
    activeToast,
    addRule,
    toggleRule,
    removeRule,
    clearEvents,
    dismissToast,
  };
}

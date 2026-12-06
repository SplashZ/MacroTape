import { useCallback, useEffect, useRef, useState } from 'react';
import type { AlertRule, Lang, QuoteData, TriggeredAlertEvent } from '../types';
import { formatPct, formatPrice, playAlertBeep } from '../utils/format';
import { TEXT } from '../utils/i18n';
import { loadAlerts, saveAlerts } from '../utils/storage';

export function useAlerts(quotes: Record<string, QuoteData> | undefined, lang: Lang = 'zh') {
  const [rules, setRules] = useState<AlertRule[]>(() => loadAlerts());
  const [events, setEvents] = useState<TriggeredAlertEvent[]>([]);
  const [activeToast, setActiveToast] = useState<TriggeredAlertEvent | null>(null);
  const cooldownRef = useRef<Record<string, number>>({});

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
    setRules((prev) => prev.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)));
  }, []);

  const removeRule = useCallback((id: string) => {
    setRules((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const clearEvents = useCallback(() => setEvents([]), []);
  const dismissToast = useCallback(() => setActiveToast(null), []);

  useEffect(() => {
    if (!quotes || rules.length === 0) return;
    const now = Date.now();

    for (const rule of rules) {
      if (!rule.enabled) continue;
      const q = quotes[rule.assetId];
      if (!q || q.price === null) continue;

      // 60s cooldown per rule so it doesn't spam every 3s
      const last = cooldownRef.current[rule.id] ?? 0;
      if (now - last < 60_000) continue;

      let matched = false;
      let detail = '';
      let dir: 'up' | 'down' = 'up';

      const t = TEXT[lang];
      if (rule.condition === 'price_above' && q.price >= rule.threshold) {
        matched = true;
        dir = 'up';
        detail = t.triggerPriceAbove(formatPrice(q.price, q.decimals, q.currency), rule.threshold);
      } else if (rule.condition === 'price_below' && q.price <= rule.threshold) {
        matched = true;
        dir = 'down';
        detail = t.triggerPriceBelow(formatPrice(q.price, q.decimals, q.currency), rule.threshold);
      } else if (rule.condition === 'pct_above' && q.changePct !== null && q.changePct >= rule.threshold) {
        matched = true;
        dir = 'up';
        detail = t.triggerPctAbove(formatPct(q.changePct), rule.threshold);
      } else if (rule.condition === 'pct_below' && q.changePct !== null && q.changePct <= -Math.abs(rule.threshold)) {
        matched = true;
        dir = 'down';
        detail = t.triggerPctBelow(formatPct(q.changePct), rule.threshold);
      }

      if (matched) {
        cooldownRef.current[rule.id] = now;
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
  }, [quotes, rules, lang]);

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
